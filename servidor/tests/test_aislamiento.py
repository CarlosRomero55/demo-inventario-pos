"""Criterio de aceptación de la fase 1: una tienda no puede ver ni tocar datos de otra."""
from datetime import timedelta

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import DBAPIError

from app.db import fijar_tienda
from app.modelos import Kardex, Sesion, Tienda, Venta, VentaLinea
from app.servicios import tiendas


def _ids(c, coleccion):
    return {x["id"] for x in c.get("/api/estado").json()[coleccion]}


def test_cada_visitante_recibe_su_propia_tienda(visitante):
    a, b = visitante(), visitante()
    ventas_a, ventas_b = _ids(a, "ventas"), _ids(b, "ventas")
    assert ventas_a and ventas_b
    assert ventas_a.isdisjoint(ventas_b)
    assert _ids(a, "productos").isdisjoint(_ids(b, "productos"))
    assert _ids(a, "clientes").isdisjoint(_ids(b, "clientes"))


def test_no_se_puede_operar_sobre_filas_de_otra_tienda(visitante):
    a, b = visitante(), visitante()
    venta_b = max(_ids(b, "ventas"))
    producto_b = min(_ids(b, "productos"))
    cliente_b = min(_ids(b, "clientes"))

    assert a.post(f"/api/ventas/{venta_b}/anular", json={"motivo": "intento ajeno"}).status_code == 404
    ajuste = {"cantidad": -1, "motivo": "intento ajeno"}
    assert a.post(f"/api/productos/{producto_b}/ajuste", json=ajuste).status_code == 404
    r = a.post("/api/ventas", json={"lineas": [{"productoId": producto_b, "cant": 1}], "metodo": "tarjeta"})
    assert r.status_code == 400 and "no está disponible" in r.json()["detail"]
    r = a.post("/api/ventas", json={"lineas": [{"productoId": min(_ids(a, "productos")), "cant": 1}],
                                    "metodo": "tarjeta", "clienteId": cliente_b})
    assert r.status_code == 404
    # La venta de B sigue intacta
    assert next(v for v in b.get("/api/estado").json()["ventas"] if v["id"] == venta_b)["estado"] == "emitida"


def test_rls_en_la_base_aunque_el_codigo_olvide_filtrar(app, visitante):
    visitante(), visitante()
    with app.state.fabrica() as db:
        tienda_a, tienda_b = db.scalars(select(Tienda.id).order_by(Tienda.id.desc()).limit(2)).all()[::-1]

    # Como pos_app y con la tienda A fijada: una consulta SIN filtro solo devuelve filas de A.
    with app.state.fabrica() as db:
        fijar_tienda(db, tienda_a)
        tiendas_vistas = set(db.scalars(select(Venta.tienda_id).distinct()))
        assert tiendas_vistas == {tienda_a}
        assert db.scalar(select(func.count()).select_from(Tienda)) == 1
        assert set(db.scalars(select(VentaLinea.tienda_id).distinct())) == {tienda_a}

    # Sin tienda fijada no se ve nada (ni siquiera el dueño de la base, gracias a FORCE ROW LEVEL SECURITY).
    with app.state.fabrica() as db:
        assert db.scalar(select(func.count()).select_from(Venta)) == 0
        db.execute(text("SET LOCAL ROLE pos_app"))
        assert db.scalar(select(func.count()).select_from(Kardex)) == 0

    # Escribir una fila con la tienda B estando fijada la A: la política WITH CHECK lo impide.
    with app.state.fabrica() as db:
        fijar_tienda(db, tienda_a)
        with pytest.raises(DBAPIError, match="row-level security"):
            db.execute(text("UPDATE ventas SET tienda_id = :b WHERE id = (SELECT min(id) FROM ventas)"),
                       {"b": tienda_b})

    # pos_app no puede leer la tabla de sesiones
    with app.state.fabrica() as db:
        fijar_tienda(db, tienda_a)
        with pytest.raises(DBAPIError, match="permission denied"):
            db.execute(select(func.count()).select_from(Sesion))


def test_las_tiendas_vencidas_se_borran_con_todos_sus_datos(app, visitante):
    c = visitante()
    with app.state.fabrica() as db:
        tid = db.scalar(select(func.max(Tienda.id)))
        db.execute(text("UPDATE tiendas SET expira_en = now() - interval '1 minute' WHERE id = :t"), {"t": tid})
        db.commit()
    assert c.get("/api/estado").status_code in (200, 401)  # la sesión aún existe hasta la limpieza
    with app.state.fabrica() as db:
        assert tiendas.borrar_vencidas(db) >= 1
        db.commit()
    with app.state.fabrica() as db:
        fijar_tienda(db, tid, como_app=False)
        assert db.scalar(select(func.count()).select_from(Venta)) == 0
        assert db.scalar(select(func.count()).select_from(Kardex)) == 0
    assert c.get("/api/estado").status_code == 401


def test_restablecer_crea_una_tienda_nueva_y_borra_la_anterior(app, visitante):
    c = visitante()
    venta = max(_ids(c, "ventas"))
    assert c.post(f"/api/ventas/{venta}/anular", json={"motivo": "prueba de restablecer"}).status_code == 200
    with app.state.fabrica() as db:
        antes = db.scalar(select(func.max(Tienda.id)))
    assert c.post("/api/demo/restablecer").status_code == 200
    assert c.get("/api/estado").status_code == 401  # hay que volver a entrar
    c.post("/api/demo/entrar", json={"usuario": "admin"})
    estado = c.get("/api/estado").json()
    assert sum(1 for v in estado["ventas"] if v["estado"] == "anulada") == 1  # solo la anulada de ejemplo
    with app.state.fabrica() as db:
        assert db.get(Tienda, antes) is None


def test_limite_de_tiendas_vivas(app, visitante, ajustes):
    with app.state.fabrica() as db:
        vivas = db.scalar(select(func.count()).select_from(Tienda))
    original = ajustes.max_tiendas
    ajustes.max_tiendas = vivas
    try:
        c = visitante(None)
        r = c.post("/api/demo/entrar", json={"usuario": "admin"})
        assert r.status_code == 503
    finally:
        ajustes.max_tiendas = original


def test_expiracion_a_24_horas(app, visitante, ajustes):
    visitante()
    with app.state.fabrica() as db:
        t = db.scalars(select(Tienda).order_by(Tienda.id.desc())).first()
        assert t.expira_en - t.creada_en == timedelta(hours=ajustes.horas_tienda)
