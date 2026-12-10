"""API del POS. La pantalla vive en Vercel y llega aquí por la reescritura /api/* (mismo origen)."""
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from .config import Ajustes
from .config import ajustes as ajustes_env
from .db import crear_fabrica
from .errores import ErrorNegocio
from .rutas import acceso, negocio
from .seguridad import Cifrador
from .servicios.tiendas import borrar_vencidas

METODOS_SEGUROS = {"GET", "HEAD", "OPTIONS"}


def create_app(ajustes: Ajustes | None = None) -> FastAPI:
    ajustes = ajustes or ajustes_env()
    app = FastAPI(title="Demo Inventario + POS", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.ajustes = ajustes
    app.state.fabrica = crear_fabrica(ajustes.database_url)
    app.state.cifrador = Cifrador(ajustes.clave_datos)

    @app.middleware("http")
    async def proteger(request: Request, llamar):
        # CSRF: toda petición que cambia datos debe traer esta cabecera. Un sitio ajeno no puede ponerla
        # sin un permiso CORS que esta API no da.
        if request.method not in METODOS_SEGUROS and request.headers.get("x-requested-with") != "fetch":
            return JSONResponse({"detail": "Petición rechazada."}, status_code=403)
        resp = await llamar(request)
        resp.headers["Cache-Control"] = "no-store"
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["Referrer-Policy"] = "no-referrer"
        resp.headers["X-Frame-Options"] = "DENY"
        return resp

    @app.exception_handler(ErrorNegocio)
    async def _negocio(_: Request, e: ErrorNegocio):
        return JSONResponse({"detail": e.mensaje}, status_code=e.estado)

    @app.exception_handler(RequestValidationError)
    async def _validacion(_: Request, e: RequestValidationError):
        campos = sorted({".".join(str(x) for x in err["loc"][1:]) for err in e.errors()})
        return JSONResponse({"detail": "Datos no válidos.", "campos": campos}, status_code=422)

    @app.get("/api/salud")
    def salud() -> dict:
        return {"ok": True}

    @app.get("/api/salud/db")
    def salud_db() -> dict:
        with app.state.fabrica() as db:
            db.execute(text("SELECT 1"))
            n = borrar_vencidas(db)
            db.commit()
        return {"ok": True, "tiendasBorradas": n}

    app.add_middleware(GZipMiddleware, minimum_size=2000)
    app.include_router(acceso.router)
    app.include_router(negocio.router)
    return app
