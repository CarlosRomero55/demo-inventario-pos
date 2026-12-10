"""Entrada, salida y modo demo (entrada con un toque, restablecer y la otra caja que vende sola)."""
import random
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from .. import semilla
from .. import serializar as ser
from ..config import Ajustes
from ..contexto import Contexto
from ..db import fijar_tienda, obtener_db
from ..errores import ErrorNegocio
from ..esquemas import DemoEntrarIn, EntrarIn
from ..modelos import Producto, Tienda, Turno, Usuario
from ..seguridad import hash_señuelo, verificar_clave
from ..servicios import operaciones as op
from ..servicios import tiendas as srv
from .deps import COOKIE_SESION, COOKIE_TIENDA, contexto

router = APIRouter(prefix="/api")


class LimiteIntentos:
    """Máximo de contraseñas fallidas por tienda y usuario en una ventana de tiempo (memoria del proceso)."""

    def __init__(self, maximo: int = 8, ventana: int = 600):
        self.maximo, self.ventana = maximo, ventana
        self._fallos: dict[str, deque[float]] = defaultdict(deque)

    def _limpiar(self, clave: str) -> deque[float]:
        q = self._fallos[clave]
        while q and q[0] < time.monotonic() - self.ventana:
            q.popleft()
        return q

    def bloqueado(self, clave: str) -> bool:
        return len(self._limpiar(clave)) >= self.maximo

    def fallo(self, clave: str) -> None:
        self._limpiar(clave).append(time.monotonic())

    def exito(self, clave: str) -> None:
        self._fallos.pop(clave, None)


limite = LimiteIntentos()


def _ajustes(request: Request) -> Ajustes:
    return request.app.state.ajustes


def _poner_cookie(resp: Response, ajustes: Ajustes, nombre: str, valor: str, horas: int) -> None:
    resp.set_cookie(nombre, valor, max_age=horas * 3600, httponly=True, secure=ajustes.produccion,
                    samesite="lax", path="/api")


def _cuentas() -> list[dict]:
    return [{"usuario": u, "nombre": n, "rol": r} for u, n, r in semilla.USUARIOS]


@router.get("/sesion")
def sesion(request: Request, db: Session = Depends(obtener_db)) -> dict:
    ajustes = _ajustes(request)
    publico = {"demo": ajustes.demo, "cuentas": _cuentas(), "claveDemo": semilla.CLAVE_DEMO if ajustes.demo else None}
    s = srv.sesion_por_token(db, request.cookies.get(COOKIE_SESION))
    if s is None:
        t = srv.tienda_por_token(db, request.cookies.get(COOKIE_TIENDA))
        return {**publico, "usuario": None,
                "tienda": {"negocio": t.config["negocio"], "expiraEn": ser.iso(t.expira_en)} if t else None}
    fijar_tienda(db, s.tienda_id)
    u, t = db.get(Usuario, s.usuario_id), db.get(Tienda, s.tienda_id)
    return {**publico, "usuario": ser.usuario(u) if u and u.activo else None,
            "tienda": {"negocio": t.config["negocio"], "expiraEn": ser.iso(t.expira_en)}}


def _tienda_del_visitante(request: Request, resp: Response, db: Session) -> Tienda:
    """La tienda de este navegador; si no tiene (o venció), se crea una nueva con datos ficticios."""
    ajustes = _ajustes(request)
    t = srv.tienda_por_token(db, request.cookies.get(COOKIE_TIENDA))
    if t is None:
        t, token = srv.crear_tienda(db, ajustes, request.app.state.cifrador)
        _poner_cookie(resp, ajustes, COOKIE_TIENDA, token, ajustes.horas_tienda)
    return t


def _abrir(request: Request, resp: Response, db: Session, tienda: Tienda, u: Usuario) -> dict:
    ajustes = _ajustes(request)
    fondo = float(tienda.config.get("fondoCaja") or 0)
    # Mismo comportamiento que antes: al entrar se abre el turno de caja si no hay uno abierto.
    if op.turno_abierto(db, u.id) is None:
        db.add(Turno(tienda_id=tienda.id, usuario_id=u.id, apertura=srv.ahora(), fondo=fondo, estado="abierto"))
        db.flush()
    datos = {"usuario": ser.usuario(u)}
    db.execute(text("RESET ROLE"))  # la tabla de sesiones solo la escribe el dueño de la base
    token = srv.abrir_sesion(db, tienda.id, u.id, ajustes.horas_sesion)
    db.commit()
    _poner_cookie(resp, ajustes, COOKIE_SESION, token, ajustes.horas_sesion)
    return datos


@router.post("/entrar")
def entrar(datos: EntrarIn, request: Request, response: Response, db: Session = Depends(obtener_db)) -> dict:
    tienda = _tienda_del_visitante(request, response, db)
    clave_limite = f"{tienda.id}:{datos.usuario.strip().lower()}"
    if limite.bloqueado(clave_limite):
        raise ErrorNegocio("Demasiados intentos. Espera unos minutos e inténtalo de nuevo.", 429)
    fijar_tienda(db, tienda.id)
    u = db.scalar(select(Usuario).where(Usuario.usuario == datos.usuario.strip().lower()))
    if u is None or not u.activo:
        verificar_clave(hash_señuelo(), datos.clave)  # mismo tiempo de respuesta exista o no el usuario
        limite.fallo(clave_limite)
        db.commit()  # conserva la tienda recién creada
        raise ErrorNegocio("Usuario o contraseña incorrectos.", 401)
    if not verificar_clave(u.clave_hash, datos.clave):
        limite.fallo(clave_limite)
        db.commit()
        raise ErrorNegocio("Usuario o contraseña incorrectos.", 401)
    limite.exito(clave_limite)
    return _abrir(request, response, db, tienda, u)


@router.post("/demo/entrar")
def demo_entrar(datos: DemoEntrarIn, request: Request, response: Response,
                db: Session = Depends(obtener_db)) -> dict:
    """Entrada con un toque a las cuentas de prueba (solo en modo demo)."""
    if not _ajustes(request).demo:
        raise ErrorNegocio("No disponible.", 404)
    tienda = _tienda_del_visitante(request, response, db)
    fijar_tienda(db, tienda.id)
    u = db.scalar(select(Usuario).where(Usuario.usuario == datos.usuario))
    if u is None or not u.activo:
        raise ErrorNegocio("Esa cuenta de prueba no existe.", 404)
    return _abrir(request, response, db, tienda, u)


@router.post("/salir")
def salir(request: Request, response: Response, db: Session = Depends(obtener_db)) -> dict:
    srv.cerrar_sesion(db, request.cookies.get(COOKIE_SESION))
    db.commit()
    response.delete_cookie(COOKIE_SESION, path="/api")
    return {"ok": True}


@router.post("/demo/restablecer")
def restablecer(request: Request, response: Response, ctx: Contexto = Depends(contexto)) -> dict:
    """Borra la tienda de este visitante y le crea una nueva con los datos iniciales."""
    if not _ajustes(request).demo:
        raise ErrorNegocio("No disponible.", 404)
    tienda_id = ctx.tienda.id
    ctx.db.rollback()
    with request.app.state.fabrica() as db:
        db.execute(delete(Tienda).where(Tienda.id == tienda_id))
        _, token = srv.crear_tienda(db, _ajustes(request), request.app.state.cifrador)
        db.commit()
    ajustes = _ajustes(request)
    _poner_cookie(response, ajustes, COOKIE_TIENDA, token, ajustes.horas_tienda)
    response.delete_cookie(COOKIE_SESION, path="/api")
    return {"ok": True}


@router.post("/demo/simular-venta")
def simular_venta(request: Request, ctx: Contexto = Depends(contexto)) -> dict:
    """Otra cajera vende en su caja: el inventario y el dashboard cambian solos mientras se explora la demo."""
    if not _ajustes(request).demo:
        raise ErrorNegocio("No disponible.", 404)
    vendedora = ctx.db.scalar(select(Usuario).where(Usuario.usuario == "cajero2"))
    candidatos = ctx.db.scalars(select(Producto).where(Producto.activo, Producto.stock >= 2)).all()
    if vendedora is None or not candidatos:
        return {"cambios": {}, "eliminados": {}, "mensaje": None}
    _, c1 = op.abrir_turno(ctx, float(ctx.config.get("fondoCaja") or 0), usuario=vendedora)
    elegidos = random.sample(candidatos, k=min(len(candidatos), random.randint(1, 2)))
    lineas = [{"productoId": p.id, "cant": float(min(int(p.stock), random.randint(1, 3))), "descPct": 0}
              for p in elegidos]
    v, cambios = op.registrar_venta(ctx, lineas=lineas, desc_global_pct=0, metodo="efectivo", tarjeta=0,
                                    transferencia=0, recibido=None, cliente_id=None, usuario=vendedora)
    if ctx.usuario.rol != "cajero":
        cambios.poner("turnos", *c1.colecciones.get("turnos", []))
    resumen = ", ".join(f"{float(x.cant):g} × {x.nombre}" for x in v.lineas)
    mensaje = f"{vendedora.nombre} (caja 2) vendió {resumen}: ${float(v.total):,.2f}"
    respuesta = cambios.json()
    if ctx.usuario.rol == "cajero":
        respuesta["cambios"].pop("ventas", None)
    respuesta["mensaje"] = mensaje
    respuesta["ventaId"] = v.id
    ctx.db.commit()
    return respuesta
