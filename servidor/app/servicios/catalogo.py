"""Productos, categorías, proveedores, configuración y clientes."""
import re

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from .. import serializar as ser
from ..contexto import Cambios, Contexto
from ..errores import ErrorNegocio, no_encontrado
from ..modelos import TIPOS_ID, Categoria, Cliente, Compra, Producto, Proveedor, Venta
from ..permisos import exigir
from .operaciones import _cantidad_valida, _kardex
from .tiendas import ahora

UNIDADES = ("unidad", "metro", "libra", "galón", "caja", "bolsa", "kilo", "litro")
RE_SKU = re.compile(r"^[A-Z0-9-]{3,20}$")
RE_CODIGO = re.compile(r"^\d{8,14}$")
RE_TEL = re.compile(r"^[0-9 +()-]{7,20}$")
RE_EMAIL = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _texto(v: str | None, maximo: int) -> str:
    return (v or "").strip()[:maximo]


# ---------------------------------------------------------------- Productos

def guardar_producto(ctx: Contexto, datos: dict, producto_id: int | None) -> Cambios:
    exigir(ctx.rol, "editar_catalogo")
    sku = _texto(datos.get("sku"), 20).upper()
    codigo = _texto(datos.get("codigo"), 14)
    nombre = _texto(datos.get("nombre"), 120)
    unidad = datos.get("unidad")
    if not RE_SKU.match(sku):
        raise ErrorNegocio("El SKU usa 3 a 20 caracteres: letras, números o guiones.")
    if codigo and not RE_CODIGO.match(codigo):
        raise ErrorNegocio("El código de barras debe tener entre 8 y 14 dígitos.")
    if len(nombre) < 3:
        raise ErrorNegocio("Escribe un nombre (mínimo 3 caracteres).")
    if unidad not in UNIDADES:
        raise ErrorNegocio("Unidad no válida.")
    if datos.get("categoriaId") is not None and ctx.db.get(Categoria, datos["categoriaId"]) is None:
        raise ErrorNegocio("La categoría no existe.")
    costo, precio, minimo = float(datos["costo"]), float(datos["precio"]), float(datos["minimo"])
    if not (0 <= costo <= 100_000) or not (0 < precio <= 100_000) or not (0 <= minimo <= 1_000_000):
        raise ErrorNegocio("Revisa costo, precio y stock mínimo.")
    repetido = select(Producto.id).where(Producto.id != (producto_id or 0))
    if ctx.db.scalar(repetido.where(Producto.sku == sku)):
        raise ErrorNegocio("Ese SKU ya existe.", 409)
    if codigo and ctx.db.scalar(repetido.where(Producto.codigo == codigo)):
        raise ErrorNegocio("Ese código ya está asignado.", 409)

    campos = {"sku": sku, "codigo": codigo, "nombre": nombre, "categoria_id": datos.get("categoriaId"),
              "unidad": unidad, "costo": costo, "precio": precio, "minimo": minimo,
              "grava": bool(datos.get("grava")), "activo": bool(datos.get("activo", True))}
    cambios = Cambios()
    if producto_id is None:
        stock = float(datos.get("stock") or 0)
        if stock < 0 or (stock and not _cantidad_valida(stock, unidad)):
            raise ErrorNegocio("Cantidad inicial inválida para la unidad elegida.")
        p = Producto(tienda_id=ctx.tienda.id, stock=stock, **campos)
        ctx.db.add(p)
        ctx.db.flush()
        if stock > 0:
            k = _kardex(ctx, p, tipo="entrada", ref="Inventario inicial", cant=stock, costo=costo, fecha=ahora())
            ctx.db.flush()
            cambios.poner("kardex", ser.kardex(k))
    else:
        p = ctx.db.get(Producto, producto_id)
        if p is None:
            raise no_encontrado("Producto no encontrado.")
        for k, v in campos.items():  # el stock solo cambia con ventas, compras y ajustes (queda en el kardex)
            setattr(p, k, v)
        ctx.db.flush()
    return cambios.poner("productos", ser.producto(p, costos=True))


# ---------------------------------------------------------------- Categorías y proveedores

def guardar_categoria(ctx: Contexto, datos: dict, id_: int | None) -> Cambios:
    exigir(ctx.rol, "editar_catalogo")
    nombre = _texto(datos.get("nombre"), 60)
    if not nombre:
        raise ErrorNegocio("El nombre es obligatorio.")
    q = select(Categoria.id).where(func.lower(Categoria.nombre) == nombre.lower(), Categoria.id != (id_ or 0))
    if ctx.db.scalar(q):
        raise ErrorNegocio("Ya existe una categoría con ese nombre.", 409)
    c = ctx.db.get(Categoria, id_) if id_ else Categoria(tienda_id=ctx.tienda.id)
    if c is None:
        raise no_encontrado("Categoría no encontrada.")
    c.nombre, c.descripcion = nombre, _texto(datos.get("descripcion"), 140)
    ctx.db.add(c)
    ctx.db.flush()
    return Cambios().poner("categorias", {"id": c.id, "nombre": c.nombre, "descripcion": c.descripcion})


def borrar_categoria(ctx: Contexto, id_: int) -> Cambios:
    exigir(ctx.rol, "editar_catalogo")
    c = ctx.db.get(Categoria, id_)
    if c is None:
        raise no_encontrado("Categoría no encontrada.")
    n = ctx.db.scalar(select(func.count()).where(Producto.categoria_id == id_))
    if n:
        raise ErrorNegocio(f"No se puede eliminar: tiene {n} producto(s) asignados.", 409)
    ctx.db.delete(c)
    return Cambios().quitar("categorias", id_)


def _proveedor_json(p: Proveedor) -> dict:
    return {"id": p.id, "nombre": p.nombre, "ruc": p.ruc, "telefono": p.telefono, "email": p.email,
            "contacto": p.contacto}


def guardar_proveedor(ctx: Contexto, datos: dict, id_: int | None) -> Cambios:
    exigir(ctx.rol, "editar_catalogo")
    nombre, ruc = _texto(datos.get("nombre"), 80), _texto(datos.get("ruc"), 13)
    tel, email = _texto(datos.get("telefono"), 20), _texto(datos.get("email"), 80)
    if not nombre:
        raise ErrorNegocio("La razón social es obligatoria.")
    if not re.match(r"^\d{10}001$", ruc):
        raise ErrorNegocio("El RUC debe tener 13 dígitos y terminar en 001.")
    if tel and not RE_TEL.match(tel):
        raise ErrorNegocio("Teléfono no válido.")
    if email and not RE_EMAIL.match(email):
        raise ErrorNegocio("Correo no válido.")
    otro = select(Proveedor.id).where(Proveedor.id != (id_ or 0))
    if ctx.db.scalar(otro.where(func.lower(Proveedor.nombre) == nombre.lower())):
        raise ErrorNegocio("Ya existe un proveedor con ese nombre.", 409)
    if ctx.db.scalar(otro.where(Proveedor.ruc == ruc)):
        raise ErrorNegocio("RUC ya registrado.", 409)
    p = ctx.db.get(Proveedor, id_) if id_ else Proveedor(tienda_id=ctx.tienda.id)
    if p is None:
        raise no_encontrado("Proveedor no encontrado.")
    p.nombre, p.ruc, p.telefono, p.email = nombre, ruc, tel, email
    p.contacto = _texto(datos.get("contacto"), 60)
    ctx.db.add(p)
    ctx.db.flush()
    return Cambios().poner("proveedores", _proveedor_json(p))


def borrar_proveedor(ctx: Contexto, id_: int) -> Cambios:
    exigir(ctx.rol, "editar_catalogo")
    p = ctx.db.get(Proveedor, id_)
    if p is None:
        raise no_encontrado("Proveedor no encontrado.")
    n = ctx.db.scalar(select(func.count()).where(Compra.proveedor_id == id_))
    if n:
        raise ErrorNegocio(f"No se puede eliminar: tiene {n} compra(s) registradas.", 409)
    ctx.db.delete(p)
    return Cambios().quitar("proveedores", id_)


# ---------------------------------------------------------------- Configuración

def guardar_config(ctx: Contexto, d: dict) -> Cambios:
    exigir(ctx.rol, "configurar")
    nuevo = {
        "negocio": _texto(d.get("negocio"), 60), "ruc": _texto(d.get("ruc"), 13),
        "telefono": _texto(d.get("telefono"), 20), "direccion": _texto(d.get("direccion"), 100),
        "mensajeTicket": _texto(d.get("mensajeTicket"), 80),
        "iva": float(d["iva"]), "stockMinimo": int(d["stockMinimo"]), "descMaxCajero": float(d["descMaxCajero"]),
        "fondoCaja": float(d["fondoCaja"]),
    }
    if len(nuevo["negocio"]) < 3:
        raise ErrorNegocio("El nombre del negocio necesita mínimo 3 caracteres.")
    if not re.match(r"^\d{13}$", nuevo["ruc"]):
        raise ErrorNegocio("El RUC tiene 13 dígitos.")
    if not (0 <= nuevo["iva"] <= 50) or not (0 <= nuevo["descMaxCajero"] <= 100):
        raise ErrorNegocio("Revisa los porcentajes de IVA y descuento.")
    if nuevo["stockMinimo"] < 0 or not (0 <= nuevo["fondoCaja"] <= 10_000):
        raise ErrorNegocio("Revisa el stock mínimo y el fondo de caja.")
    ctx.tienda.config = {**ctx.tienda.config, **nuevo}
    ctx.db.flush()
    return Cambios().poner("config", ctx.tienda.config)


# ---------------------------------------------------------------- Clientes

def validar_identificacion(tipo: str, ident: str) -> str:
    ident = ident.strip().upper()
    if tipo not in TIPOS_ID:
        raise ErrorNegocio("Tipo de identificación no válido.")
    if tipo == "cedula" and not re.match(r"^\d{10}$", ident):
        raise ErrorNegocio("La cédula tiene 10 dígitos.")
    if tipo == "ruc" and not re.match(r"^\d{10}\d{3}$", ident):
        raise ErrorNegocio("El RUC tiene 13 dígitos.")
    if tipo == "pasaporte" and not re.match(r"^[A-Z0-9]{5,20}$", ident):
        raise ErrorNegocio("El pasaporte usa de 5 a 20 letras o números.")
    if ident in ("9999999999", "9999999999999"):
        raise ErrorNegocio("Para consumidor final no hace falta registrar un cliente.")
    return ident


def cliente_json(ctx: Contexto, c: Cliente) -> dict:
    return ser.cliente(c, ctx.cifrador.descifrar(c.identificacion_cifrada))


def guardar_cliente(ctx: Contexto, d: dict, id_: int | None) -> Cambios:
    exigir(ctx.rol, "editar_clientes")
    tipo = d.get("tipoId") or ""
    ident = validar_identificacion(tipo, d.get("identificacion") or "")
    nombre = _texto(d.get("nombre"), 120)
    tel, email = _texto(d.get("telefono"), 20), _texto(d.get("email"), 120)
    if len(nombre) < 3:
        raise ErrorNegocio("Escribe el nombre o la razón social (mínimo 3 caracteres).")
    if tel and not RE_TEL.match(tel):
        raise ErrorNegocio("Teléfono no válido.")
    if email and not RE_EMAIL.match(email):
        raise ErrorNegocio("Correo no válido.")
    huella = ctx.cifrador.huella(ctx.tienda.id, ident)
    if ctx.db.scalar(select(Cliente.id).where(Cliente.identificacion_hash == huella, Cliente.id != (id_ or 0))):
        raise ErrorNegocio("Ya hay un cliente con esa identificación.", 409)
    c = ctx.db.get(Cliente, id_) if id_ else Cliente(tienda_id=ctx.tienda.id, creado_en=ahora())
    if c is None:
        raise no_encontrado("Cliente no encontrado.")
    c.tipo_id, c.identificacion_cifrada, c.identificacion_hash = tipo, ctx.cifrador.cifrar(ident), huella
    c.nombre, c.telefono, c.email, c.direccion = nombre, tel, email, _texto(d.get("direccion"), 200)
    ctx.db.add(c)
    try:
        ctx.db.flush()
    except IntegrityError as e:  # dos cajas registrando al mismo cliente a la vez
        raise ErrorNegocio("Ya hay un cliente con esa identificación.", 409) from e
    return Cambios().poner("clientes", cliente_json(ctx, c))


def borrar_cliente(ctx: Contexto, id_: int) -> Cambios:
    exigir(ctx.rol, "borrar_clientes")
    c = ctx.db.get(Cliente, id_)
    if c is None:
        raise no_encontrado("Cliente no encontrado.")
    n = ctx.db.scalar(select(func.count()).where(Venta.cliente_id == id_))
    if n:
        raise ErrorNegocio(f"No se puede eliminar: tiene {n} venta(s) a su nombre.", 409)
    ctx.db.delete(c)
    return Cambios().quitar("clientes", id_)
