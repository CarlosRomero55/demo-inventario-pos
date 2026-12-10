"""Las pruebas corren contra PostgreSQL real: el aislamiento por tienda (RLS) no se puede probar en SQLite.

TEST_DATABASE_URL debe apuntar a una base desechable cuyo dueño NO sea superusuario (como en Neon).
"""
import os

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from app.config import Ajustes
from app.main import create_app

URL = os.environ.get("TEST_DATABASE_URL", "postgresql+psycopg://pos:pos_dev@localhost/pos_test")


@pytest.fixture(scope="session")
def ajustes() -> Ajustes:
    datos = {"DATABASE_URL": URL, "CLAVE_DATOS": "clave-de-pruebas-0123456789", "DEMO_MODE": True}
    return Ajustes.model_validate(datos)


@pytest.fixture(scope="session")
def app(ajustes):
    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(os.path.dirname(__file__), "..", "migrations"))
    cfg.attributes["url"] = ajustes.database_url
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")
    return create_app(ajustes)


@pytest.fixture
def visitante(app):
    """Un navegador nuevo: su propia cookie y, al entrar, su propia tienda."""
    def nuevo(usuario: str | None = "admin") -> TestClient:
        c = TestClient(app, headers={"X-Requested-With": "fetch"})
        if usuario:
            r = c.post("/api/demo/entrar", json={"usuario": usuario})
            assert r.status_code == 200, r.text
        return c
    return nuevo


def entrar_como(cliente: TestClient, usuario: str) -> TestClient:
    """Cambia de usuario dentro de la misma tienda (misma cookie de tienda)."""
    cliente.post("/api/salir")
    r = cliente.post("/api/demo/entrar", json={"usuario": usuario})
    assert r.status_code == 200, r.text
    return cliente
