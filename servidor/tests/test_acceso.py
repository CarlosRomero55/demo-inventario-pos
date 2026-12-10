"""Entrada, sesiones, CSRF, cabeceras y datos de la demo."""
from datetime import datetime

from app.seguridad import Cifrador
from app.semilla import ZONA, construir
from tests.conftest import entrar_como


def test_entrar_con_contrasena_y_limite_de_intentos(visitante):
    c = visitante(None)
    assert c.get("/api/sesion").json()["usuario"] is None
    assert c.get("/api/estado").status_code == 401
    r = c.post("/api/entrar", json={"usuario": "cajero", "clave": "incorrecta"})
    assert r.status_code == 401 and r.json()["detail"] == "Usuario o contraseña incorrectos."
    r = c.post("/api/entrar", json={"usuario": "no-existe", "clave": "x"})
    assert r.status_code == 401 and r.json()["detail"] == "Usuario o contraseña incorrectos."
    r = c.post("/api/entrar", json={"usuario": "CAJERO", "clave": "demo123"})
    assert r.status_code == 200 and r.json()["usuario"]["rol"] == "cajero"
    assert c.get("/api/sesion").json()["usuario"]["usuario"] == "cajero"
    c.post("/api/salir")
    for _ in range(8):
        c.post("/api/entrar", json={"usuario": "admin", "clave": "mal"})
    assert c.post("/api/entrar", json={"usuario": "admin", "clave": "demo123"}).status_code == 429


def test_cambiar_de_usuario_mantiene_la_tienda(visitante):
    c = visitante("admin")
    ventas = {v["id"] for v in c.get("/api/estado").json()["ventas"]}
    entrar_como(c, "supervisor")
    assert {v["id"] for v in c.get("/api/estado").json()["ventas"]} == ventas


def test_cookies_seguras(visitante):
    c = visitante(None)
    r = c.post("/api/demo/entrar", json={"usuario": "admin"})
    cookies = r.headers.get_list("set-cookie")
    assert any(x.startswith("pos_sesion=") for x in cookies)
    for x in cookies:
        assert "HttpOnly" in x and "SameSite=lax" in x and "Path=/api" in x


def test_csrf_y_cabeceras(app):
    from fastapi.testclient import TestClient
    sin_cabecera = TestClient(app)
    assert sin_cabecera.post("/api/demo/entrar", json={"usuario": "admin"}).status_code == 403
    r = sin_cabecera.get("/api/salud")
    assert r.json() == {"ok": True}
    assert r.headers["cache-control"] == "no-store" and r.headers["x-content-type-options"] == "nosniff"
    assert sin_cabecera.get("/docs").status_code == 404


def test_entrada_rechaza_campos_extra(visitante):
    c = visitante(None)
    assert c.post("/api/demo/entrar", json={"usuario": "admin", "rol": "admin"}).status_code == 422


def test_semilla_igual_a_la_de_la_pantalla():
    """Mismos números que js/seed.js para la misma fecha (verificado con Node el 9/12/2026)."""
    d = construir(datetime(2026, 12, 9, 15, 30, tzinfo=ZONA))
    assert len(d.ventas) == 1160
    assert round(sum(v["total"] for v in d.ventas), 2) == 16428.87
    assert len(d.kardex) == 2454
    assert [p["stock"] for p in d.productos[:5]] == [18, 34, 29, 15, 22]
    assert all(c["identificacion"].startswith(("99", "DEMO")) for c in d.clientes)  # ficticias


def test_cifrador():
    c = Cifrador("una-clave-cualquiera-larga")
    a, b = c.cifrar("0912345678"), c.cifrar("0912345678")
    assert a != b and c.descifrar(a) == "0912345678"
    assert c.huella(1, "x") != c.huella(2, "x")
