"""Ventas, anulaciones, compras, ajustes y turnos de caja.

Regla de oro: el servidor no confía en el navegador. Precios, costos, IVA, totales, stock y permisos se toman
de la base y se recalculan aquí; del navegador solo se aceptan cantidades, descuentos y la forma de pago.
"""
from datetime import datetime, timedelta

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from .. import serializar as ser
from ..calculos import costo_promedio, r2, totales
from ..contexto import Cambios, Contexto
from ..errores import ErrorNegocio, no_encontrado, prohibido
from ..modelos import Cliente, Compra, CompraLinea, Kardex, Producto, Proveedor, Turno, Usuario, Venta, VentaLinea
from ..permisos import exigir, puede
from .tiendas import ahora

METODOS = ("efectivo", "tarjeta", "transferencia", "mixto")


def _siguiente(db: Session, contador: str) -> int:
    """Número correlativo por tienda. El UPDATE bloquea la fila: dos cajas no reciben el mismo número."""
    columna = {"venta": "ultima_venta", "compra": "ultima_compra", "proforma": "ultima_proforma"}[contador]
    return db.execute(text(f"UPDATE tiendas SET {columna} = {columna} + 1 RETURNING {columna}")).scalar_one()


def _productos_bloqueados(db: Session, ids: list[int]) -> dict[int, Producto]:
    filas = db.scalars(select(Producto).where(Producto.id.in_(ids)).order_by(Producto.id).with_for_update()).all()
    return {p.id: p for p in filas}


def _kardex(ctx: Contexto, p: Producto, *, tipo: str, ref: str, cant: float, costo: float, fecha: datetime,
            motivo: str = "") -> Kardex:
    k = Kardex(tienda_id=ctx.tienda.id, fecha=fecha, producto_id=p.id, tipo=tipo, ref=ref, cant=cant,
               saldo=p.stock, costo=costo, usuario_id=ctx.usuario.id, motivo=motivo)
    ctx.db.add(k)
    return k


def _decimales(unidad: str) -> int:
    return 2 if unidad in ("metro", "libra", "galón", "kilo", "litro") else 0


def _cantidad_valida(cant: float, unidad: str) -> bool:
    return cant > 0 and round(cant, _decimales(unidad)) == round(cant, 6)


# ---------------------------------------------------------------- Turnos

def turno_abierto(db: Session, usuario_id: int) -> Turno | None:
    return db.scalar(select(Turno).where(Turno.usuario_id == usuario_id, Turno.estado == "abierto"))


def abrir_turno(ctx: Contexto, fondo: float, usuario: Usuario | None = None) -> tuple[Turno, Cambios]:
    quien = usuario or ctx.usuario
    existente = turno_abierto(ctx.db, quien.id)
    if existente:
        return existente, Cambios()
    if not (0 <= fondo <= 10000):
        raise ErrorNegocio("El fondo de caja debe estar entre 0 y 10 000 USD.")
    t = Turno(tienda_id=ctx.tienda.id, usuario_id=quien.id, apertura=ahora(), fondo=r2(fondo), estado="abierto")
    ctx.db.add(t)
    ctx.db.flush()
    return t, Cambios().poner("turnos", ser.turno(t))


def resumen_turno(db: Session, t: Turno) -> dict:
    ventas = db.scalars(select(Venta).where(Venta.turno_id == t.id)).all()
    emitidas = [v for v in ventas if v.estado == "emitida"]
    suma = lambda campo: r2(sum(float(getattr(v, campo)) for v in emitidas))  # noqa: E731
    r = {"ventas": len(emitidas), "anuladas": len(ventas) - len(emitidas), "efectivo": suma("pago_efectivo"),
         "tarjeta": suma("pago_tarjeta"), "transferencia": suma("pago_transferencia"), "total": suma("total")}
    r["esperado"] = r2(float(t.fondo) + r["efectivo"])
    return r


def cerrar_turno(ctx: Contexto, turno_id: int, contado: float, observacion: str) -> Cambios:
    t = ctx.db.get(Turno, turno_id, with_for_update=True)
    if t is None or t.estado != "abierto":
        raise ErrorNegocio("El turno no está abierto.", 409)
    if t.usuario_id != ctx.usuario.id and not puede(ctx.rol, "cerrar_turno_ajeno"):
        raise prohibido("No puedes cerrar el turno de otro usuario.")
    if not (0 <= contado <= 1_000_000):
        raise ErrorNegocio("El efectivo contado no es válido.")
    r = resumen_turno(ctx.db, t)
    diferencia = r2(contado - r["esperado"])
    if abs(diferencia) >= 0.01 and len(observacion.strip()) < 5:
        raise ErrorNegocio("Explica la diferencia en la observación (mínimo 5 caracteres).")
    t.estado = "cerrado"
    t.cierre = {"fecha": ser.iso(ahora()), **r, "contado": r2(contado), "diferencia": diferencia,
                "observacion": observacion.strip(), "cerradoPor": ctx.usuario.id}
    return Cambios().poner("turnos", ser.turno(t))


# ---------------------------------------------------------------- Ventas

def registrar_venta(ctx: Contexto, *, lineas: list[dict], desc_global_pct: float, metodo: str, tarjeta: float,
                    transferencia: float, recibido: float | None, cliente_id: int | None,
                    usuario: Usuario | None = None) -> tuple[Venta, Cambios]:
    vendedor = usuario or ctx.usuario
    exigir(vendedor.rol, "vender")
    if not lineas:
        raise ErrorNegocio("El carrito está vacío.")
    if metodo not in METODOS:
        raise ErrorNegocio("Método de pago no válido.")
    turno = turno_abierto(ctx.db, vendedor.id)
    if turno is None:
        raise ErrorNegocio("Abre tu turno de caja antes de vender.", 409)

    # Una línea por producto (si llegan repetidas se suman) y tope de descuento según el rol.
    agrupadas: dict[int, dict] = {}
    for lin in lineas:
        x = agrupadas.setdefault(lin["productoId"], {"cant": 0.0, "descPct": lin.get("descPct") or 0})
        x["cant"] += lin["cant"]
        x["descPct"] = max(x["descPct"], lin.get("descPct") or 0)
    limite = float(ctx.config.get("descMaxCajero") or 0)
    if not puede(vendedor.rol, "descuento_sin_tope"):
        if desc_global_pct > limite or any(x["descPct"] > limite for x in agrupadas.values()):
            raise prohibido(f"El descuento máximo para cajero es {limite:g} %. Pide autorización a un supervisor.")

    productos = _productos_bloqueados(ctx.db, list(agrupadas))
    calc = []
    for pid, x in agrupadas.items():
        p = productos.get(pid)
        if p is None or not p.activo:
            raise ErrorNegocio("Uno de los productos ya no está disponible.")
        if not _cantidad_valida(x["cant"], p.unidad):
            raise ErrorNegocio(f"Cantidad inválida en {p.nombre}.")
        if x["cant"] > float(p.stock):
            raise ErrorNegocio(f"Stock insuficiente de {p.nombre} (disponible: {float(p.stock):g}).", 409)
        calc.append({"p": p, "cant": x["cant"], "precio": float(p.precio), "grava": p.grava, "descPct": x["descPct"]})
    t = totales(calc, desc_global_pct, float(ctx.config.get("iva") or 0))

    # Pagos: el servidor reparte el total; del navegador solo toma tarjeta/transferencia en el pago mixto.
    pago = {"efectivo": 0.0, "tarjeta": 0.0, "transferencia": 0.0}
    if metodo == "mixto":
        if tarjeta < 0 or transferencia < 0:
            raise ErrorNegocio("Los montos de pago no pueden ser negativos.")
        pago["tarjeta"], pago["transferencia"] = r2(tarjeta), r2(transferencia)
        pago["efectivo"] = r2(t["total"] - pago["tarjeta"] - pago["transferencia"])
        if pago["efectivo"] < 0:
            raise ErrorNegocio("Tarjeta + transferencia superan el total.")
    else:
        pago[metodo] = t["total"]
    if recibido is None:  # efectivo exacto (la caja simulada de la demo)
        recibido = pago["efectivo"]
    if pago["efectivo"] > 0 and recibido + 0.005 < pago["efectivo"]:
        raise ErrorNegocio("El efectivo recibido es menor al monto a cobrar en efectivo.")
    if recibido > 100_000:
        raise ErrorNegocio("El efectivo recibido no es válido.")

    if cliente_id is not None and ctx.db.get(Cliente, cliente_id) is None:
        raise no_encontrado("El cliente no existe.")

    momento = ahora()
    v = Venta(tienda_id=ctx.tienda.id, numero=_siguiente(ctx.db, "venta"), fecha=momento, usuario_id=vendedor.id,
              turno_id=turno.id, cliente_id=cliente_id, desc_global_pct=desc_global_pct, **t, metodo=metodo,
              pago_efectivo=pago["efectivo"], pago_tarjeta=pago["tarjeta"], pago_transferencia=pago["transferencia"],
              recibido=r2(recibido) if pago["efectivo"] > 0 else 0,
              vuelto=r2(recibido - pago["efectivo"]) if pago["efectivo"] > 0 else 0, estado="emitida")
    for c in calc:
        p = c["p"]
        v.lineas.append(VentaLinea(tienda_id=ctx.tienda.id, producto_id=p.id, sku=p.sku, nombre=p.nombre,
                                   cant=c["cant"], precio=p.precio, costo=p.costo, grava=p.grava,
                                   desc_pct=c["descPct"]))
    ctx.db.add(v)
    ctx.db.flush()
    cambios, kardex = Cambios(), []
    for c in calc:
        p = c["p"]
        p.stock = r2(float(p.stock) - c["cant"])
        k = _kardex(ctx, p, tipo="salida", ref=f"Venta V-{v.numero:06d}", cant=-c["cant"], costo=float(p.costo),
                    fecha=momento)
        k.usuario_id = vendedor.id
        kardex.append(k)
        cambios.poner("productos", ser.producto(p, costos=ctx.costos))
    ctx.db.flush()
    if ctx.costos:
        cambios.poner("kardex", *[ser.kardex(k) for k in kardex])
    if vendedor.id == ctx.usuario.id or puede(ctx.rol, "ver_todas_las_ventas"):
        cambios.poner("ventas", ser.venta(v, costos=ctx.costos))
    return v, cambios


def anular_venta(ctx: Contexto, venta_id: int, motivo: str) -> Cambios:
    exigir(ctx.rol, "anular_venta", "Solo un supervisor o administrador puede anular ventas.")
    motivo = motivo.strip()
    if len(motivo) < 5:
        raise ErrorNegocio("El motivo es obligatorio (mínimo 5 caracteres).")
    v = ctx.db.get(Venta, venta_id, with_for_update=True)
    if v is None:
        raise no_encontrado("La venta no existe.")
    if v.estado == "anulada":
        raise ErrorNegocio("La venta ya está anulada.", 409)
    momento = ahora()
    v.estado, v.anulada_en, v.anulada_por, v.motivo_anulacion = "anulada", momento, ctx.usuario.id, motivo
    productos = _productos_bloqueados(ctx.db, [x.producto_id for x in v.lineas])
    cambios = Cambios()
    kardex = []
    for lin in v.lineas:
        p = productos[lin.producto_id]
        p.stock = r2(float(p.stock) + float(lin.cant))
        kardex.append(_kardex(ctx, p, tipo="entrada", ref=f"Anulación V-{v.numero:06d}", cant=float(lin.cant),
                              costo=float(p.costo), fecha=momento, motivo=motivo))
        cambios.poner("productos", ser.producto(p, costos=True))
    ctx.db.flush()
    cambios.poner("kardex", *[ser.kardex(k) for k in kardex])
    return cambios.poner("ventas", ser.venta(v, costos=True))


# ---------------------------------------------------------------- Compras y ajustes

def registrar_compra(ctx: Contexto, *, proveedor_id: int, factura: str, fecha: datetime | None,
                     lineas: list[dict]) -> Cambios:
    exigir(ctx.rol, "registrar_compra")
    if ctx.db.get(Proveedor, proveedor_id) is None:
        raise ErrorNegocio("Selecciona un proveedor.")
    if not lineas:
        raise ErrorNegocio("Agrega al menos un producto.")
    momento = ahora()
    fecha = fecha or momento
    if fecha > momento + timedelta(days=1) or fecha < momento - timedelta(days=366):
        raise ErrorNegocio("La fecha de la compra debe estar dentro del último año.")
    productos = _productos_bloqueados(ctx.db, [x["productoId"] for x in lineas])
    c = Compra(tienda_id=ctx.tienda.id, numero=_siguiente(ctx.db, "compra"), fecha=fecha, proveedor_id=proveedor_id,
               factura=factura.strip()[:30], total=0, usuario_id=ctx.usuario.id)
    cambios, kardex, total = Cambios(), [], 0.0
    for x in lineas:
        p = productos.get(x["productoId"])
        if p is None:
            raise ErrorNegocio("Producto inválido en la compra.")
        if not _cantidad_valida(x["cant"], p.unidad) or not (0 <= x["costo"] <= 100_000):
            raise ErrorNegocio(f"Cantidad o costo inválido en {p.nombre}.")
        nuevo_costo = costo_promedio(float(p.stock), float(p.costo), x["cant"], x["costo"])
        p.stock = r2(float(p.stock) + x["cant"])
        p.costo = nuevo_costo
        c.lineas.append(CompraLinea(tienda_id=ctx.tienda.id, producto_id=p.id, nombre=p.nombre, cant=x["cant"],
                                    costo=x["costo"]))
        total += x["cant"] * x["costo"]
        kardex.append(_kardex(ctx, p, tipo="entrada", ref=f"Compra C-{c.numero:05d}", cant=x["cant"],
                              costo=x["costo"], fecha=fecha))
        cambios.poner("productos", ser.producto(p, costos=True))
    c.total = r2(total)
    ctx.db.add(c)
    ctx.db.flush()
    cambios.poner("kardex", *[ser.kardex(k) for k in kardex])
    return cambios.poner("compras", ser.compra(c))


def ajustar_inventario(ctx: Contexto, producto_id: int, cantidad: float, motivo: str) -> Cambios:
    exigir(ctx.rol, "ajustar_inventario")
    motivo = motivo.strip()
    if len(motivo) < 5:
        raise ErrorNegocio("El motivo del ajuste es obligatorio (mínimo 5 caracteres).")
    p = _productos_bloqueados(ctx.db, [producto_id]).get(producto_id)
    if p is None:
        raise no_encontrado("Producto no encontrado.")
    if cantidad == 0 or not _cantidad_valida(abs(cantidad), p.unidad):
        raise ErrorNegocio("La cantidad del ajuste no es válida.")
    if float(p.stock) + cantidad < 0:
        raise ErrorNegocio(f"El ajuste dejaría el stock en negativo (actual: {float(p.stock):g}).")
    p.stock = r2(float(p.stock) + cantidad)
    k = _kardex(ctx, p, tipo="ajuste", ref="Ajuste manual", cant=cantidad, costo=float(p.costo), fecha=ahora(),
                motivo=motivo)
    ctx.db.flush()
    return Cambios().poner("productos", ser.producto(p, costos=True)).poner("kardex", ser.kardex(k))


def siguiente_proforma(ctx: Contexto) -> int:
    return _siguiente(ctx.db, "proforma")
