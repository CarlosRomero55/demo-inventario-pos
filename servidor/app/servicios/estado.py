"""Todo lo que la pantalla necesita al entrar, filtrado según el rol."""
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from .. import serializar as ser
from ..contexto import Contexto
from ..modelos import Categoria, Cliente, Compra, Kardex, Producto, Proveedor, Turno, Usuario, Venta
from ..permisos import puede
from .catalogo import _proveedor_json, cliente_json


def estado(ctx: Contexto) -> dict:
    db, costos = ctx.db, ctx.costos
    ventas_q = select(Venta).options(selectinload(Venta.lineas)).order_by(Venta.id)
    turnos_q = select(Turno).order_by(Turno.id)
    if not puede(ctx.rol, "ver_todas_las_ventas"):
        # El cajero ve solo sus propios turnos y las ventas de esos turnos (para el cierre y el reimpreso).
        turnos_q = turnos_q.where(Turno.usuario_id == ctx.usuario.id)
        ventas_q = ventas_q.where(Venta.usuario_id == ctx.usuario.id, Venta.turno_id.is_not(None))
    datos = {
        "config": ctx.tienda.config,
        "usuarios": [ser.usuario(u) for u in db.scalars(select(Usuario).order_by(Usuario.id))],
        "categorias": [{"id": c.id, "nombre": c.nombre, "descripcion": c.descripcion}
                       for c in db.scalars(select(Categoria).order_by(Categoria.id))],
        "productos": [ser.producto(p, costos=costos) for p in db.scalars(select(Producto).order_by(Producto.id))],
        "clientes": [cliente_json(ctx, c) for c in db.scalars(select(Cliente).order_by(Cliente.nombre))],
        "ventas": [ser.venta(v, costos=costos) for v in db.scalars(ventas_q)],
        "turnos": [ser.turno(t) for t in db.scalars(turnos_q)],
        "proveedores": [], "compras": [], "kardex": [],
    }
    if costos:
        datos["proveedores"] = [_proveedor_json(p) for p in db.scalars(select(Proveedor).order_by(Proveedor.id))]
        datos["compras"] = [ser.compra(c) for c in
                            db.scalars(select(Compra).options(selectinload(Compra.lineas)).order_by(Compra.id))]
        datos["kardex"] = [ser.kardex(k) for k in db.scalars(select(Kardex).order_by(Kardex.id))]
    return datos
