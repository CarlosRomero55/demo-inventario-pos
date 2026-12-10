"""Rutas del negocio. Cada una: valida la entrada, llama al servicio, arma la respuesta y confirma."""
from fastapi import APIRouter, Depends

from ..contexto import Cambios, Contexto
from ..esquemas import (
    AjusteIn,
    CategoriaIn,
    CierreIn,
    ClienteIn,
    CompraIn,
    ConfigIn,
    MotivoIn,
    ProductoIn,
    ProveedorIn,
    TurnoIn,
    VentaIn,
)
from ..servicios import catalogo, operaciones
from ..servicios.estado import estado
from .deps import contexto

router = APIRouter(prefix="/api")


def _listo(ctx: Contexto, cambios: Cambios, **extra) -> dict:
    respuesta = {**cambios.json(), **extra}  # se arma antes del commit, mientras la tienda sigue fijada
    ctx.db.commit()
    return respuesta


@router.get("/estado")
def ver_estado(ctx: Contexto = Depends(contexto)) -> dict:
    return estado(ctx)


# ---------------------------------------------------------------- Caja

@router.post("/turnos")
def abrir_turno(datos: TurnoIn, ctx: Contexto = Depends(contexto)) -> dict:
    t, cambios = operaciones.abrir_turno(ctx, datos.fondo)
    return _listo(ctx, cambios, turnoId=t.id)


@router.post("/turnos/{turno_id}/cerrar")
def cerrar_turno(turno_id: int, datos: CierreIn, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, operaciones.cerrar_turno(ctx, turno_id, datos.contado, datos.observacion))


@router.post("/ventas")
def vender(datos: VentaIn, ctx: Contexto = Depends(contexto)) -> dict:
    v, cambios = operaciones.registrar_venta(
        ctx, lineas=[x.model_dump() for x in datos.lineas], desc_global_pct=datos.descGlobalPct,
        metodo=datos.metodo, tarjeta=datos.tarjeta, transferencia=datos.transferencia, recibido=datos.recibido,
        cliente_id=datos.clienteId)
    return _listo(ctx, cambios, ventaId=v.id)


@router.post("/ventas/{venta_id}/anular")
def anular(venta_id: int, datos: MotivoIn, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, operaciones.anular_venta(ctx, venta_id, datos.motivo))


@router.post("/proformas")
def numero_proforma(ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, Cambios(), numero=operaciones.siguiente_proforma(ctx))


# ---------------------------------------------------------------- Inventario

@router.post("/compras")
def comprar(datos: CompraIn, ctx: Contexto = Depends(contexto)) -> dict:
    cambios = operaciones.registrar_compra(ctx, proveedor_id=datos.proveedorId, factura=datos.factura,
                                           fecha=datos.fecha, lineas=[x.model_dump() for x in datos.lineas])
    return _listo(ctx, cambios)


@router.post("/productos/{producto_id}/ajuste")
def ajustar(producto_id: int, datos: AjusteIn, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, operaciones.ajustar_inventario(ctx, producto_id, datos.cantidad, datos.motivo))


@router.post("/productos")
def crear_producto(datos: ProductoIn, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, catalogo.guardar_producto(ctx, datos.model_dump(), None))


@router.put("/productos/{producto_id}")
def editar_producto(producto_id: int, datos: ProductoIn, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, catalogo.guardar_producto(ctx, datos.model_dump(), producto_id))


@router.post("/categorias")
@router.put("/categorias/{id_}")
def guardar_categoria(datos: CategoriaIn, id_: int | None = None, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, catalogo.guardar_categoria(ctx, datos.model_dump(), id_))


@router.delete("/categorias/{id_}")
def borrar_categoria(id_: int, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, catalogo.borrar_categoria(ctx, id_))


@router.post("/proveedores")
@router.put("/proveedores/{id_}")
def guardar_proveedor(datos: ProveedorIn, id_: int | None = None, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, catalogo.guardar_proveedor(ctx, datos.model_dump(), id_))


@router.delete("/proveedores/{id_}")
def borrar_proveedor(id_: int, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, catalogo.borrar_proveedor(ctx, id_))


@router.put("/config")
def guardar_config(datos: ConfigIn, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, catalogo.guardar_config(ctx, datos.model_dump()))


# ---------------------------------------------------------------- Clientes

@router.post("/clientes")
@router.put("/clientes/{id_}")
def guardar_cliente(datos: ClienteIn, id_: int | None = None, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, catalogo.guardar_cliente(ctx, datos.model_dump(), id_))


@router.delete("/clientes/{id_}")
def borrar_cliente(id_: int, ctx: Contexto = Depends(contexto)) -> dict:
    return _listo(ctx, catalogo.borrar_cliente(ctx, id_))
