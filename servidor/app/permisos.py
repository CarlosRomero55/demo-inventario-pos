"""Matriz de permisos por rol. Se valida en el servidor en cada acción; la pantalla solo oculta botones."""
from .errores import prohibido

ADMIN, SUPERVISOR, CAJERO = "admin", "supervisor", "cajero"
TODOS = {ADMIN, SUPERVISOR, CAJERO}
GERENCIA = {ADMIN, SUPERVISOR}

PERMISOS: dict[str, set[str]] = {
    "vender": TODOS,
    "descuento_sin_tope": GERENCIA,
    "anular_venta": GERENCIA,
    "registrar_compra": GERENCIA,
    "ajustar_inventario": GERENCIA,
    "ver_costos": GERENCIA,           # costos, compras, kardex, reportes
    "ver_todas_las_ventas": GERENCIA,
    "cerrar_turno_ajeno": GERENCIA,
    "editar_catalogo": {ADMIN},       # productos, categorías, proveedores
    "configurar": {ADMIN},
    "editar_clientes": TODOS,         # el cajero registra al cliente al facturar
    "borrar_clientes": {ADMIN},
}


def puede(rol: str, accion: str) -> bool:
    return rol in PERMISOS[accion]


def exigir(rol: str, accion: str, mensaje: str | None = None) -> None:
    if not puede(rol, accion):
        raise prohibido(mensaje or "Tu rol no tiene permiso para esta acción.")
