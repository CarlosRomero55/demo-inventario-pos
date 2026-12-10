"""Modelo de datos. Todas las tablas con datos del negocio llevan `tienda_id` y quedan protegidas por RLS
(ver migrations/versions/0001_inicial.py). Los montos usan NUMERIC: nunca coma flotante en la base."""
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

ROLES = ("admin", "supervisor", "cajero")
TIPOS_ID = ("cedula", "ruc", "pasaporte")

Dinero = Numeric(12, 2)
Cantidad = Numeric(12, 2)
Costo = Numeric(12, 4)


class Base(DeclarativeBase):
    pass


def _tienda() -> Mapped[int]:
    return mapped_column(BigInteger, ForeignKey("tiendas.id", ondelete="CASCADE"), index=True)


class Tienda(Base):
    __tablename__ = "tiendas"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    creada_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expira_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    config: Mapped[dict] = mapped_column(JSONB)
    ultima_venta: Mapped[int] = mapped_column(Integer, default=0)
    ultima_compra: Mapped[int] = mapped_column(Integer, default=0)
    ultima_proforma: Mapped[int] = mapped_column(Integer, default=0)


class Usuario(Base):
    __tablename__ = "usuarios"
    __table_args__ = (UniqueConstraint("tienda_id", "usuario"),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    usuario: Mapped[str] = mapped_column(String(40))
    nombre: Mapped[str] = mapped_column(String(80))
    rol: Mapped[str] = mapped_column(String(12))
    clave_hash: Mapped[str] = mapped_column(String(200))
    activo: Mapped[bool] = mapped_column(Boolean, default=True)


class Sesion(Base):
    """Sin RLS: se consulta antes de saber la tienda. Solo la lee el dueño de la base, nunca `pos_app`."""
    __tablename__ = "sesiones"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    usuario_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuarios.id", ondelete="CASCADE"))
    creada_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expira_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Categoria(Base):
    __tablename__ = "categorias"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    nombre: Mapped[str] = mapped_column(String(80))
    descripcion: Mapped[str] = mapped_column(String(200), default="")


class Proveedor(Base):
    __tablename__ = "proveedores"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    nombre: Mapped[str] = mapped_column(String(120))
    ruc: Mapped[str] = mapped_column(String(13), default="")
    telefono: Mapped[str] = mapped_column(String(30), default="")
    email: Mapped[str] = mapped_column(String(120), default="")
    contacto: Mapped[str] = mapped_column(String(80), default="")


class Producto(Base):
    __tablename__ = "productos"
    __table_args__ = (UniqueConstraint("tienda_id", "sku"), Index("ix_productos_codigo", "tienda_id", "codigo"))
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    sku: Mapped[str] = mapped_column(String(30))
    codigo: Mapped[str] = mapped_column(String(30), default="")
    nombre: Mapped[str] = mapped_column(String(120))
    categoria_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("categorias.id", ondelete="SET NULL"))
    unidad: Mapped[str] = mapped_column(String(20))
    costo: Mapped[Decimal] = mapped_column(Costo)
    precio: Mapped[Decimal] = mapped_column(Dinero)
    grava: Mapped[bool] = mapped_column(Boolean, default=True)
    stock: Mapped[Decimal] = mapped_column(Cantidad)
    minimo: Mapped[Decimal] = mapped_column(Cantidad)
    activo: Mapped[bool] = mapped_column(Boolean, default=True)


class Cliente(Base):
    """La identificación se guarda cifrada; `identificacion_hash` permite buscar y evitar duplicados."""
    __tablename__ = "clientes"
    __table_args__ = (UniqueConstraint("tienda_id", "identificacion_hash"),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    tipo_id: Mapped[str] = mapped_column(String(10))
    identificacion_cifrada: Mapped[str] = mapped_column(Text)
    identificacion_hash: Mapped[str] = mapped_column(String(64))
    nombre: Mapped[str] = mapped_column(String(120))
    telefono: Mapped[str] = mapped_column(String(30), default="")
    email: Mapped[str] = mapped_column(String(120), default="")
    direccion: Mapped[str] = mapped_column(String(200), default="")
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Turno(Base):
    __tablename__ = "turnos"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    usuario_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuarios.id"))
    apertura: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    fondo: Mapped[Decimal] = mapped_column(Dinero)
    estado: Mapped[str] = mapped_column(String(10), default="abierto")
    cierre: Mapped[dict | None] = mapped_column(JSONB)


class Venta(Base):
    __tablename__ = "ventas"
    __table_args__ = (UniqueConstraint("tienda_id", "numero"), Index("ix_ventas_fecha", "tienda_id", "fecha"))
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    numero: Mapped[int] = mapped_column(Integer)
    fecha: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    usuario_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuarios.id"))
    turno_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("turnos.id"))
    cliente_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("clientes.id", ondelete="SET NULL"))
    desc_global_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=0)
    bruto: Mapped[Decimal] = mapped_column(Dinero)
    descuento: Mapped[Decimal] = mapped_column(Dinero)
    sub0: Mapped[Decimal] = mapped_column(Dinero)
    sub15: Mapped[Decimal] = mapped_column(Dinero)
    iva: Mapped[Decimal] = mapped_column(Dinero)
    total: Mapped[Decimal] = mapped_column(Dinero)
    metodo: Mapped[str] = mapped_column(String(14))
    pago_efectivo: Mapped[Decimal] = mapped_column(Dinero, default=0)
    pago_tarjeta: Mapped[Decimal] = mapped_column(Dinero, default=0)
    pago_transferencia: Mapped[Decimal] = mapped_column(Dinero, default=0)
    recibido: Mapped[Decimal] = mapped_column(Dinero, default=0)
    vuelto: Mapped[Decimal] = mapped_column(Dinero, default=0)
    estado: Mapped[str] = mapped_column(String(10), default="emitida")
    anulada_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    anulada_por: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("usuarios.id"))
    motivo_anulacion: Mapped[str | None] = mapped_column(String(200))
    lineas: Mapped[list["VentaLinea"]] = relationship(
        back_populates="venta", order_by="VentaLinea.id", cascade="all, delete-orphan", lazy="selectin"
    )


class VentaLinea(Base):
    __tablename__ = "venta_lineas"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    venta_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("ventas.id", ondelete="CASCADE"), index=True)
    producto_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("productos.id"))
    sku: Mapped[str] = mapped_column(String(30))
    nombre: Mapped[str] = mapped_column(String(120))
    cant: Mapped[Decimal] = mapped_column(Cantidad)
    precio: Mapped[Decimal] = mapped_column(Dinero)
    costo: Mapped[Decimal] = mapped_column(Costo)
    grava: Mapped[bool] = mapped_column(Boolean)
    desc_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=0)
    venta: Mapped[Venta] = relationship(back_populates="lineas")


class Compra(Base):
    __tablename__ = "compras"
    __table_args__ = (UniqueConstraint("tienda_id", "numero"),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    numero: Mapped[int] = mapped_column(Integer)
    fecha: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    proveedor_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("proveedores.id", ondelete="SET NULL"))
    factura: Mapped[str] = mapped_column(String(30), default="")
    total: Mapped[Decimal] = mapped_column(Dinero)
    usuario_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuarios.id"))
    lineas: Mapped[list["CompraLinea"]] = relationship(
        back_populates="compra", order_by="CompraLinea.id", cascade="all, delete-orphan", lazy="selectin"
    )


class CompraLinea(Base):
    __tablename__ = "compra_lineas"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    compra_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("compras.id", ondelete="CASCADE"), index=True)
    producto_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("productos.id"))
    nombre: Mapped[str] = mapped_column(String(120))
    cant: Mapped[Decimal] = mapped_column(Cantidad)
    costo: Mapped[Decimal] = mapped_column(Costo)
    compra: Mapped[Compra] = relationship(back_populates="lineas")


class Kardex(Base):
    __tablename__ = "kardex"
    __table_args__ = (Index("ix_kardex_producto", "tienda_id", "producto_id", "id"),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tienda_id: Mapped[int] = _tienda()
    fecha: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    producto_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("productos.id"))
    tipo: Mapped[str] = mapped_column(String(10))
    ref: Mapped[str] = mapped_column(String(60))
    cant: Mapped[Decimal] = mapped_column(Cantidad)
    saldo: Mapped[Decimal] = mapped_column(Cantidad)
    costo: Mapped[Decimal] = mapped_column(Costo)
    usuario_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("usuarios.id"))
    motivo: Mapped[str] = mapped_column(String(200), default="")


# Tablas con datos del negocio: RLS forzado (ni el dueño de la base las ve sin fijar la tienda).
TABLAS_TIENDA = (
    "usuarios", "categorias", "proveedores", "productos", "clientes", "turnos",
    "ventas", "venta_lineas", "compras", "compra_lineas", "kardex",
)
