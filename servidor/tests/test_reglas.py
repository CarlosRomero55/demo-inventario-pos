"""Reglas del negocio validadas en el servidor: totales, topes, roles, stock, costo promedio y caja."""
import pytest
from sqlalchemy import select

from app.calculos import costo_promedio, totales
from app.modelos import Cliente
from tests.conftest import entrar_como


def _producto(estado, **filtro):
    return next(p for p in estado["productos"] if all(p[k] == v for k, v in filtro.items()))


def test_el_servidor_calcula_los_totales_con_sus_precios(visitante):
    c = visitante("cajero")
    e = c.get("/api/estado").json()
    martillo = _producto(e, nombre="Martillo de uña 16 oz")
    semillas = _producto(e, nombre="Semillas de césped 1 kg")
    r = c.post("/api/ventas", json={"lineas": [{"productoId": martillo["id"], "cant": 2, "descPct": 5},
                                               {"productoId": semillas["id"], "cant": 1}],
                                    "descGlobalPct": 0, "metodo": "efectivo", "recibido": 30})
    assert r.status_code == 200, r.text
    v = r.json()["cambios"]["ventas"][0]
    esperado = totales([{"cant": 2, "precio": 8.50, "grava": True, "descPct": 5},
                        {"cant": 1, "precio": 7.20, "grava": False, "descPct": 0}], 0, 15)
    assert v["total"] == esperado["total"] == 25.77
    assert v["sub15"] == 16.15 and v["sub0"] == 7.2 and v["iva"] == 2.42
    assert v["pagos"]["efectivo"] == 25.77 and v["vuelto"] == 4.23
    assert v["numero"].startswith("V-")
    assert "costo" not in v["lineas"][0]  # el cajero no ve costos


@pytest.mark.parametrize("campo", [{"total": 0.01}, {"lineas": [{"productoId": 1, "cant": 1, "precio": 0.01}]}])
def test_no_acepta_precios_ni_totales_del_navegador(visitante, campo):
    c = visitante("cajero")
    pid = c.get("/api/estado").json()["productos"][0]["id"]
    cuerpo = {"lineas": [{"productoId": pid, "cant": 1}], "metodo": "tarjeta", **campo}
    if "lineas" in campo:
        cuerpo["lineas"][0]["productoId"] = pid
    assert c.post("/api/ventas", json=cuerpo).status_code == 422


def test_cajero_no_puede_saltarse_el_tope_de_descuento(visitante):
    c = visitante("cajero")
    pid = _producto(c.get("/api/estado").json(), nombre="Martillo de uña 16 oz")["id"]
    for cuerpo in ({"lineas": [{"productoId": pid, "cant": 1, "descPct": 50}], "metodo": "tarjeta"},
                   {"lineas": [{"productoId": pid, "cant": 1}], "descGlobalPct": 11, "metodo": "tarjeta"},
                   # dos líneas del mismo producto no permiten esconder el descuento
                   {"lineas": [{"productoId": pid, "cant": 1}, {"productoId": pid, "cant": 1, "descPct": 90}],
                    "metodo": "tarjeta"}):
        r = c.post("/api/ventas", json=cuerpo)
        assert r.status_code == 403, cuerpo
        assert "máximo para cajero es 10 %" in r.json()["detail"]
    ok = c.post("/api/ventas", json={"lineas": [{"productoId": pid, "cant": 1, "descPct": 10}], "metodo": "tarjeta"})
    assert ok.status_code == 200
    entrar_como(c, "supervisor")
    r = c.post("/api/ventas", json={"lineas": [{"productoId": pid, "cant": 1, "descPct": 50}], "metodo": "tarjeta"})
    assert r.status_code == 200 and r.json()["cambios"]["ventas"][0]["total"] == 4.89


def test_permisos_por_rol(visitante):
    c = visitante("cajero")
    e = c.get("/api/estado").json()
    assert e["compras"] == [] and e["kardex"] == [] and e["proveedores"] == []
    assert all("costo" not in p for p in e["productos"])
    venta = c.post("/api/ventas", json={"lineas": [{"productoId": e["productos"][0]["id"], "cant": 1}],
                                        "metodo": "tarjeta"}).json()["ventaId"]
    pid = e["productos"][0]["id"]
    prohibidas = [
        ("post", f"/api/ventas/{venta}/anular", {"motivo": "me equivoqué"}),
        ("post", "/api/compras", {"proveedorId": 1, "lineas": [{"productoId": pid, "cant": 1, "costo": 1}]}),
        ("post", f"/api/productos/{pid}/ajuste", {"cantidad": -1, "motivo": "se perdió"}),
        ("put", "/api/config", {"negocio": "Otra", "ruc": "0999999999001", "iva": 0, "stockMinimo": 1,
                                "descMaxCajero": 100, "fondoCaja": 0}),
        ("post", "/api/categorias", {"nombre": "Nueva"}),
    ]
    for metodo, url, cuerpo in prohibidas:
        assert getattr(c, metodo)(url, json=cuerpo).status_code == 403, url
    # El cajero sí puede registrar clientes (los necesita al facturar), pero no borrarlos.
    r = c.post("/api/clientes", json={"tipoId": "cedula", "identificacion": "9900000017", "nombre": "Cliente prueba"})
    assert r.status_code == 200
    assert c.delete(f"/api/clientes/{r.json()['cambios']['clientes'][0]['id']}").status_code == 403

    entrar_como(c, "supervisor")
    assert c.post(f"/api/ventas/{venta}/anular", json={"motivo": "me equivoqué"}).status_code == 200
    assert c.post("/api/categorias", json={"nombre": "Nueva"}).status_code == 403  # catálogo: solo admin


def test_stock_kardex_y_anulacion(visitante):
    c = visitante("admin")
    p = _producto(c.get("/api/estado").json(), nombre="Breaker 20 A")
    assert c.post("/api/ventas", json={"lineas": [{"productoId": p["id"], "cant": p["stock"] + 1}],
                                       "metodo": "tarjeta"}).status_code == 409
    r = c.post("/api/ventas", json={"lineas": [{"productoId": p["id"], "cant": 1}], "metodo": "tarjeta"}).json()
    assert r["cambios"]["productos"][0]["stock"] == p["stock"] - 1
    k = r["cambios"]["kardex"][0]
    assert k["tipo"] == "salida" and k["cant"] == -1 and k["saldo"] == p["stock"] - 1
    assert c.post(f"/api/ventas/{r['ventaId']}/anular", json={"motivo": "no"}).status_code == 400
    a = c.post(f"/api/ventas/{r['ventaId']}/anular", json={"motivo": "Cliente desistió"}).json()
    assert a["cambios"]["productos"][0]["stock"] == p["stock"]
    assert a["cambios"]["ventas"][0]["anulacion"]["motivo"] == "Cliente desistió"
    assert c.post(f"/api/ventas/{r['ventaId']}/anular", json={"motivo": "otra vez"}).status_code == 409


def test_unidades_enteras_no_aceptan_decimales(visitante):
    c = visitante("cajero")
    e = c.get("/api/estado").json()
    martillo = _producto(e, unidad="unidad")
    cable = _producto(e, unidad="metro")
    assert c.post("/api/ventas", json={"lineas": [{"productoId": martillo["id"], "cant": 0.5}],
                                       "metodo": "tarjeta"}).status_code == 400
    assert c.post("/api/ventas", json={"lineas": [{"productoId": cable["id"], "cant": 2.5}],
                                       "metodo": "tarjeta"}).status_code == 200


def test_pago_mixto_y_efectivo_insuficiente(visitante):
    c = visitante("cajero")
    pid = _producto(c.get("/api/estado").json(), nombre="Grifo de lavabo")["id"]  # 16.50 + IVA = 18.98
    linea = [{"productoId": pid, "cant": 1}]
    assert c.post("/api/ventas", json={"lineas": linea, "metodo": "efectivo", "recibido": 10}).status_code == 400
    assert c.post("/api/ventas", json={"lineas": linea, "metodo": "mixto", "tarjeta": 30}).status_code == 400
    v = c.post("/api/ventas", json={"lineas": linea, "metodo": "mixto", "tarjeta": 10, "transferencia": 5,
                                    "recibido": 5}).json()["cambios"]["ventas"][0]
    assert v["pagos"] == {"efectivo": 3.98, "tarjeta": 10.0, "transferencia": 5.0}
    assert v["vuelto"] == 1.02


def test_compra_con_costo_promedio(visitante):
    c = visitante("supervisor")
    e = c.get("/api/estado").json()
    p = _producto(e, nombre="Martillo de uña 16 oz")
    prov = e["proveedores"][0]["id"]
    r = c.post("/api/compras", json={"proveedorId": prov, "factura": "001-001-000000123",
                                     "lineas": [{"productoId": p["id"], "cant": 10, "costo": 6.0}]})
    assert r.status_code == 200, r.text
    nuevo = r.json()["cambios"]["productos"][0]
    assert nuevo["stock"] == p["stock"] + 10
    assert nuevo["costo"] == costo_promedio(p["stock"], p["costo"], 10, 6.0)
    assert r.json()["cambios"]["compras"][0]["numero"] == "C-00009"


def test_cierre_de_turno(visitante):
    c = visitante("cajero")
    e = c.get("/api/estado").json()
    turno = e["turnos"][0]
    pid = _producto(e, nombre="Flexómetro 5 m")["id"]  # 4.50 + IVA = 5.18
    c.post("/api/ventas", json={"lineas": [{"productoId": pid, "cant": 1}], "metodo": "efectivo", "recibido": 10})
    r = c.post(f"/api/turnos/{turno['id']}/cerrar", json={"contado": 50})
    assert r.status_code == 400 and "observación" in r.json()["detail"]
    r = c.post(f"/api/turnos/{turno['id']}/cerrar", json={"contado": 55.18})
    cierre = r.json()["cambios"]["turnos"][0]["cierre"]
    assert cierre["esperado"] == 55.18 and cierre["diferencia"] == 0 and cierre["ventas"] == 1
    r = c.post("/api/ventas", json={"lineas": [{"productoId": pid, "cant": 1}], "metodo": "tarjeta"})
    assert r.status_code == 409  # sin turno abierto no se vende


def test_clientes_con_identificacion_cifrada(app, visitante):
    c = visitante("cajero")
    r = c.post("/api/clientes", json={"tipoId": "ruc", "identificacion": "9912345678001",
                                      "nombre": "Ferretería Amiga (ficticia)", "email": "x@y.example"})
    assert r.status_code == 200, r.text
    cid = r.json()["cambios"]["clientes"][0]["id"]
    assert r.json()["cambios"]["clientes"][0]["identificacion"] == "9912345678001"
    duplicado = c.post("/api/clientes", json={"tipoId": "ruc", "identificacion": "9912345678001", "nombre": "Otra"})
    assert duplicado.status_code == 409
    assert c.post("/api/clientes", json={"tipoId": "cedula", "identificacion": "123",
                                         "nombre": "Corta"}).status_code == 400
    with app.state.fabrica() as db:
        from app.db import fijar_tienda
        from app.modelos import Tienda
        tid = db.scalar(select(Tienda.id).order_by(Tienda.id.desc()))
        fijar_tienda(db, tid)
        guardado = db.get(Cliente, cid)
        assert "9912345678001" not in guardado.identificacion_cifrada
        assert app.state.cifrador.descifrar(guardado.identificacion_cifrada) == "9912345678001"


def test_cliente_en_la_venta_y_no_se_borra_con_ventas(visitante):
    c = visitante("admin")
    e = c.get("/api/estado").json()
    cliente = e["clientes"][0]
    pid = e["productos"][0]["id"]
    v = c.post("/api/ventas", json={"lineas": [{"productoId": pid, "cant": 1}], "metodo": "tarjeta",
                                    "clienteId": cliente["id"]}).json()["cambios"]["ventas"][0]
    assert v["clienteId"] == cliente["id"]
    assert c.delete(f"/api/clientes/{cliente['id']}").status_code == 409


def test_catalogo_admin(visitante):
    c = visitante("admin")
    e = c.get("/api/estado").json()
    cat = e["categorias"][0]["id"]
    nuevo = {"sku": "her-099", "codigo": "", "nombre": "Martillo de goma", "categoriaId": cat, "unidad": "unidad",
             "costo": 3.1, "precio": 5.5, "minimo": 2, "grava": True, "activo": True, "stock": 7}
    r = c.post("/api/productos", json=nuevo).json()
    p = r["cambios"]["productos"][0]
    assert p["sku"] == "HER-099" and p["stock"] == 7
    assert r["cambios"]["kardex"][0]["ref"] == "Inventario inicial"
    assert c.post("/api/productos", json=nuevo).status_code == 409
    editado = c.put(f"/api/productos/{p['id']}", json={**nuevo, "precio": 6, "stock": 999}).json()
    assert editado["cambios"]["productos"][0]["stock"] == 7  # editar no cambia el stock
    assert c.delete(f"/api/categorias/{cat}").status_code == 409
    prov = c.post("/api/proveedores", json={"nombre": "Proveedor nuevo", "ruc": "0999000009001"}).json()
    assert c.delete(f"/api/proveedores/{prov['cambios']['proveedores'][0]['id']}").json()["eliminados"]


def test_simulacion_de_la_otra_caja(visitante):
    c = visitante("admin")
    r = c.post("/api/demo/simular-venta").json()
    assert "caja 2" in r["mensaje"]
    venta = r["cambios"]["ventas"][0]
    assert venta["id"] == r["ventaId"] and venta["pagos"]["efectivo"] == venta["total"] == venta["recibido"]
    assert any(t["usuarioId"] == venta["usuarioId"] for t in r["cambios"]["turnos"])  # abrió su turno
    cajero = visitante("cajero")
    r2 = cajero.post("/api/demo/simular-venta").json()
    assert "ventas" not in r2["cambios"]  # el cajero no ve ventas de otra caja
    assert all("costo" not in p for p in r2["cambios"]["productos"])
