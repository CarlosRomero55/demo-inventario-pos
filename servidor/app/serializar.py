"""Convierte filas de la base al formato que ya usa la pantalla (camelCase, números y fechas ISO).

Mantener este formato permitió pasar la pantalla al servidor sin tocar sus vistas. Lo que un rol no debe ver
(costos para el cajero) se quita aquí, no en la pantalla.
"""
from datetime import UTC, datetime

from .modelos import Cliente, Compra, Kardex, Producto, Turno, Usuario, Venta


def n(x) -> float:
    return float(x) if x is not None else 0.0


def iso(d: datetime | None) -> str | None:
    if d is None:
        return None
    return d.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def usuario(u: Usuario) -> dict:
    return {"id": u.id, "usuario": u.usuario, "nombre": u.nombre, "rol": u.rol, "activo": u.activo}


def producto(p: Producto, *, costos: bool) -> dict:
    d = {"id": p.id, "sku": p.sku, "codigo": p.codigo, "nombre": p.nombre, "categoriaId": p.categoria_id,
         "unidad": p.unidad, "precio": n(p.precio), "grava": p.grava, "stock": n(p.stock),
         "minimo": n(p.minimo), "activo": p.activo}
    if costos:
        d["costo"] = n(p.costo)
    return d


def venta(v: Venta, *, costos: bool) -> dict:
    lineas = []
    for lin in v.lineas:
        x = {"productoId": lin.producto_id, "sku": lin.sku, "nombre": lin.nombre, "cant": n(lin.cant),
             "precio": n(lin.precio), "grava": lin.grava, "descPct": n(lin.desc_pct)}
        if costos:
            x["costo"] = n(lin.costo)
        lineas.append(x)
    return {
        "id": v.id, "numero": f"V-{v.numero:06d}", "fecha": iso(v.fecha), "usuarioId": v.usuario_id,
        "turnoId": v.turno_id, "clienteId": v.cliente_id, "lineas": lineas, "descGlobalPct": n(v.desc_global_pct),
        "bruto": n(v.bruto), "descuento": n(v.descuento), "sub0": n(v.sub0), "sub15": n(v.sub15), "iva": n(v.iva),
        "total": n(v.total), "metodo": v.metodo,
        "pagos": {"efectivo": n(v.pago_efectivo), "tarjeta": n(v.pago_tarjeta),
                  "transferencia": n(v.pago_transferencia)},
        "recibido": n(v.recibido), "vuelto": n(v.vuelto), "estado": v.estado,
        "anulacion": None if v.estado != "anulada" else {
            "motivo": v.motivo_anulacion, "usuarioId": v.anulada_por, "fecha": iso(v.anulada_en)},
    }


def compra(c: Compra) -> dict:
    return {"id": c.id, "numero": f"C-{c.numero:05d}", "fecha": iso(c.fecha), "proveedorId": c.proveedor_id,
            "factura": c.factura, "total": n(c.total), "usuarioId": c.usuario_id,
            "lineas": [{"productoId": x.producto_id, "nombre": x.nombre, "cant": n(x.cant), "costo": n(x.costo)}
                       for x in c.lineas]}


def kardex(k: Kardex) -> dict:
    return {"id": k.id, "fecha": iso(k.fecha), "productoId": k.producto_id, "tipo": k.tipo, "ref": k.ref,
            "cant": n(k.cant), "saldo": n(k.saldo), "costo": n(k.costo), "usuarioId": k.usuario_id,
            "motivo": k.motivo}


def turno(t: Turno) -> dict:
    return {"id": t.id, "usuarioId": t.usuario_id, "apertura": iso(t.apertura), "fondo": n(t.fondo),
            "estado": t.estado, "cierre": t.cierre}


def cliente(c: Cliente, identificacion: str) -> dict:
    return {"id": c.id, "tipoId": c.tipo_id, "identificacion": identificacion, "nombre": c.nombre,
            "telefono": c.telefono, "email": c.email, "direccion": c.direccion}
