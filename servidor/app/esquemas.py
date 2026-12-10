"""Lo que el servidor acepta del navegador. Todo tiene límites: nada de listas o textos sin tope."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class Entrada(BaseModel):
    model_config = ConfigDict(extra="forbid")


class EntrarIn(Entrada):
    usuario: str = Field(max_length=40)
    clave: str = Field(max_length=200)


class DemoEntrarIn(Entrada):
    usuario: str = Field(max_length=40)


class LineaVentaIn(Entrada):
    productoId: int
    cant: float = Field(gt=0, le=100_000)
    descPct: float = Field(0, ge=0, le=100)


class VentaIn(Entrada):
    lineas: list[LineaVentaIn] = Field(min_length=1, max_length=200)
    descGlobalPct: float = Field(0, ge=0, le=100)
    metodo: str = Field(max_length=14)
    tarjeta: float = Field(0, ge=0, le=1_000_000)
    transferencia: float = Field(0, ge=0, le=1_000_000)
    recibido: float = Field(0, ge=0, le=1_000_000)
    clienteId: int | None = None


class MotivoIn(Entrada):
    motivo: str = Field(max_length=200)


class LineaCompraIn(Entrada):
    productoId: int
    cant: float = Field(gt=0, le=1_000_000)
    costo: float = Field(ge=0, le=100_000)


class CompraIn(Entrada):
    proveedorId: int
    factura: str = Field("", max_length=30)
    fecha: datetime | None = None
    lineas: list[LineaCompraIn] = Field(min_length=1, max_length=200)


class AjusteIn(Entrada):
    cantidad: float = Field(ge=-1_000_000, le=1_000_000)
    motivo: str = Field(max_length=200)


class TurnoIn(Entrada):
    fondo: float = Field(ge=0, le=10_000)


class CierreIn(Entrada):
    contado: float = Field(ge=0, le=1_000_000)
    observacion: str = Field("", max_length=200)


class ProductoIn(Entrada):
    sku: str = Field(max_length=20)
    codigo: str = Field("", max_length=14)
    nombre: str = Field(max_length=120)
    categoriaId: int | None = None
    unidad: str = Field(max_length=20)
    costo: float = Field(ge=0, le=100_000)
    precio: float = Field(ge=0, le=100_000)
    minimo: float = Field(ge=0, le=1_000_000)
    grava: bool = True
    activo: bool = True
    stock: float = Field(0, ge=0, le=1_000_000)


class CategoriaIn(Entrada):
    nombre: str = Field(max_length=60)
    descripcion: str = Field("", max_length=140)


class ProveedorIn(Entrada):
    nombre: str = Field(max_length=80)
    ruc: str = Field(max_length=13)
    contacto: str = Field("", max_length=60)
    telefono: str = Field("", max_length=20)
    email: str = Field("", max_length=80)


class ConfigIn(Entrada):
    negocio: str = Field(max_length=60)
    ruc: str = Field(max_length=13)
    telefono: str = Field("", max_length=20)
    direccion: str = Field("", max_length=100)
    mensajeTicket: str = Field("", max_length=80)
    iva: float = Field(ge=0, le=50)
    stockMinimo: int = Field(ge=0, le=1_000_000)
    descMaxCajero: float = Field(ge=0, le=100)
    fondoCaja: float = Field(ge=0, le=10_000)


class ClienteIn(Entrada):
    tipoId: str = Field(max_length=10)
    identificacion: str = Field(max_length=20)
    nombre: str = Field(max_length=120)
    telefono: str = Field("", max_length=20)
    email: str = Field("", max_length=120)
    direccion: str = Field("", max_length=200)
