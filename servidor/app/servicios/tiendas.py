"""Tiendas por visitante: creación con datos ficticios, sesiones y borrado a las 24 horas.

Estas funciones corren con el usuario dueño de la base (no con `pos_app`) porque crean y borran tiendas
completas. Aun así, para insertar los datos de una tienda fijan `app.tienda_id`: con RLS forzado, ni el
dueño puede escribir filas de una tienda que no sea la fijada.
"""
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, insert, select, text
from sqlalchemy.orm import Session

from .. import semilla
from ..config import Ajustes
from ..db import fijar_tienda
from ..errores import ErrorNegocio
from ..modelos import (
    Categoria,
    Cliente,
    Compra,
    CompraLinea,
    Kardex,
    Producto,
    Proveedor,
    Sesion,
    Tienda,
    Usuario,
    Venta,
    VentaLinea,
)
from ..seguridad import Cifrador, hash_clave, huella_token, nuevo_token

_hash_demo: str | None = None


def _clave_demo_hash() -> str:
    # Un solo hash argon2 por proceso: crear una tienda no debe tardar 4 × 50 ms solo en contraseñas.
    global _hash_demo
    if _hash_demo is None:
        _hash_demo = hash_clave(semilla.CLAVE_DEMO)
    return _hash_demo


def ahora() -> datetime:
    return datetime.now(UTC)


def borrar_vencidas(db: Session) -> int:
    """Borra las tiendas vencidas. El borrado en cascada llega a todas sus tablas."""
    r = db.execute(delete(Tienda).where(Tienda.expira_en < ahora()))
    db.execute(delete(Sesion).where(Sesion.expira_en < ahora()))
    return r.rowcount or 0


def tienda_por_token(db: Session, token: str | None) -> Tienda | None:
    if not token:
        return None
    t = db.scalar(select(Tienda).where(Tienda.token_hash == huella_token(token)))
    if t is None or t.expira_en < ahora():
        return None
    return t


def crear_tienda(
    db: Session, ajustes: Ajustes, cifrador: Cifrador, momento: datetime | None = None
) -> tuple[Tienda, str]:
    borrar_vencidas(db)
    vivas = db.scalar(select(func.count()).select_from(Tienda)) or 0
    if vivas >= ajustes.max_tiendas:
        raise ErrorNegocio("La demo tiene muchas visitas en este momento. Vuelve a intentarlo en unos minutos.", 503)
    momento = momento or ahora()
    token = nuevo_token()
    datos = semilla.construir(momento)
    tienda = Tienda(token_hash=huella_token(token), creada_en=momento,
                    expira_en=momento + timedelta(hours=ajustes.horas_tienda), config=datos.config)
    db.add(tienda)
    db.flush()
    poblar(db, tienda, datos, cifrador)
    return tienda, token


def _insertar(db: Session, modelo, filas: list[dict]) -> list[int]:
    """Inserta en bloque y devuelve los id en el mismo orden de `filas`."""
    if not filas:
        return []
    r = db.execute(insert(modelo).returning(modelo.id, sort_by_parameter_order=True), filas)
    return [x[0] for x in r.all()]


def poblar(db: Session, tienda: Tienda, d: semilla.DatosSemilla, cifrador: Cifrador) -> None:
    tid = tienda.id
    fijar_tienda(db, tid, como_app=False)
    hash_demo = _clave_demo_hash()

    ids_u = _insertar(db, Usuario, [
        {"tienda_id": tid, "usuario": u, "nombre": nom, "rol": rol, "clave_hash": hash_demo, "activo": True}
        for u, nom, rol in semilla.USUARIOS])
    U = dict(zip(range(1, len(ids_u) + 1), ids_u, strict=True))

    ids_c = _insertar(db, Categoria, [{"tienda_id": tid, "nombre": c["nombre"], "descripcion": c["descripcion"]}
                                      for c in d.categorias])
    C = {c["id"]: i for c, i in zip(d.categorias, ids_c, strict=True)}
    ids_pv = _insertar(db, Proveedor, [{"tienda_id": tid, **{k: v for k, v in p.items() if k != "id"}}
                                       for p in d.proveedores])
    PV = {p["id"]: i for p, i in zip(d.proveedores, ids_pv, strict=True)}
    ids_p = _insertar(db, Producto, [
        {"tienda_id": tid, "sku": p["sku"], "codigo": p["codigo"], "nombre": p["nombre"],
         "categoria_id": C[p["categoriaId"]], "unidad": p["unidad"], "costo": p["costo"], "precio": p["precio"],
         "grava": p["grava"], "stock": p["stock"], "minimo": p["minimo"], "activo": True}
        for p in d.productos])
    P = {p["id"]: i for p, i in zip(d.productos, ids_p, strict=True)}
    ids_cl = _insertar(db, Cliente, [
        {"tienda_id": tid, "tipo_id": c["tipoId"], "identificacion_cifrada": cifrador.cifrar(c["identificacion"]),
         "identificacion_hash": cifrador.huella(tid, c["identificacion"]), "nombre": c["nombre"],
         "telefono": c["telefono"], "email": c["email"], "direccion": c["direccion"], "creado_en": tienda.creada_en}
        for c in d.clientes])
    CL = {c["id"]: i for c, i in zip(d.clientes, ids_cl, strict=True)}

    ids_v = _insertar(db, Venta, [
        {"tienda_id": tid, "numero": v["numero"], "fecha": v["fecha"], "usuario_id": U[v["usuarioId"]],
         "turno_id": None, "cliente_id": CL.get(v["clienteId"]), "desc_global_pct": 0, "bruto": v["bruto"],
         "descuento": v["descuento"], "sub0": v["sub0"], "sub15": v["sub15"], "iva": v["iva"], "total": v["total"],
         "metodo": v["metodo"], "pago_efectivo": v["pagos"]["efectivo"], "pago_tarjeta": v["pagos"]["tarjeta"],
         "pago_transferencia": v["pagos"]["transferencia"], "recibido": v["recibido"], "vuelto": v["vuelto"],
         "estado": v["estado"],
         "anulada_en": v["anulacion"]["fecha"] if v["anulacion"] else None,
         "anulada_por": U[v["anulacion"]["usuarioId"]] if v["anulacion"] else None,
         "motivo_anulacion": v["anulacion"]["motivo"] if v["anulacion"] else None}
        for v in d.ventas])
    db.execute(insert(VentaLinea), [
        {"tienda_id": tid, "venta_id": vid, "producto_id": P[x["productoId"]], "sku": x["sku"], "nombre": x["nombre"],
         "cant": x["cant"], "precio": x["precio"], "costo": x["costo"], "grava": x["grava"], "desc_pct": x["descPct"]}
        for v, vid in zip(d.ventas, ids_v, strict=True) for x in v["lineas"]])

    ids_co = _insertar(db, Compra, [
        {"tienda_id": tid, "numero": c["numero"], "fecha": c["fecha"], "proveedor_id": PV[c["proveedorId"]],
         "factura": c["factura"], "total": c["total"], "usuario_id": U[c["usuarioId"]]}
        for c in d.compras])
    db.execute(insert(CompraLinea), [
        {"tienda_id": tid, "compra_id": cid, "producto_id": P[x["productoId"]], "nombre": x["nombre"],
         "cant": x["cant"], "costo": x["costo"]}
        for c, cid in zip(d.compras, ids_co, strict=True) for x in c["lineas"]])
    db.execute(insert(Kardex), [
        {"tienda_id": tid, "fecha": k["fecha"], "producto_id": P[k["productoId"]], "tipo": k["tipo"], "ref": k["ref"],
         "cant": k["cant"], "saldo": k["saldo"], "costo": k["costo"], "usuario_id": U[k["usuarioId"]],
         "motivo": k["motivo"]}
        for k in d.kardex])
    db.execute(text("UPDATE tiendas SET ultima_venta = :v, ultima_compra = :c WHERE id = :t"),
               {"v": len(d.ventas), "c": len(d.compras), "t": tid})


# ---------------------------------------------------------------- Sesiones

def abrir_sesion(db: Session, tienda_id: int, usuario_id: int, horas: int) -> str:
    token = nuevo_token()
    m = ahora()
    db.add(Sesion(token_hash=huella_token(token), tienda_id=tienda_id, usuario_id=usuario_id, creada_en=m,
                  expira_en=m + timedelta(hours=horas)))
    return token


def sesion_por_token(db: Session, token: str | None) -> Sesion | None:
    if not token:
        return None
    s = db.get(Sesion, huella_token(token))
    if s is None or s.expira_en < ahora():
        return None
    return s


def cerrar_sesion(db: Session, token: str | None) -> None:
    if token:
        db.execute(delete(Sesion).where(Sesion.token_hash == huella_token(token)))
