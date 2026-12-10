"""Datos 100 % ficticios de «Ferretería El Tornillo»: 40 productos y 60 días de ventas.

Es una traducción fiel de `js/seed.js`: mismo generador (mulberry32, semilla 20261113) y mismas reglas, así
que la tienda del servidor se ve igual que la demo anterior. Las fechas se calculan en la hora de Ecuador.
"""
import math
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

ZONA = ZoneInfo("America/Guayaquil")
EPS = 2.220446049250313e-16

CATEGORIAS = [
    ("Herramientas manuales", "Martillos, alicates, llaves y medición"),
    ("Eléctricos", "Cables, focos, tomas e interruptores"),
    ("Plomería", "Tubería PVC, accesorios y grifería"),
    ("Pinturas", "Pinturas, brochas, rodillos y lijas"),
    ("Tornillería y fijaciones", "Clavos, tornillos, tacos y selladores"),
    ("Jardín y agro", "Semillas, fertilizantes y herramientas agrícolas"),
]

PROVEEDORES = [
    ("Distribuidora Ficticia Tornimax", "0999000001001", "04-000-1001", "ventas@tornimax.example", "Ricardo Mena"),
    ("Electro Demo del Pacífico", "0999000002001", "04-000-1002", "pedidos@electrodemo.example", "Gabriela Torres"),
    ("Hidrotubos Demo", "0999000003001", "04-000-1003", "contacto@hidrotubos.example", "Mario Cedeño"),
    ("Colores de Prueba S.A.", "0999000004001", "04-000-1004", "ventas@colores.example", "Diana Ruiz"),
    ("Agroinsumos Ejemplo", "0999000005001", "04-000-1005", "info@agroejemplo.example", "Héctor Bravo"),
]

PROV_POR_CATEGORIA = {1: 1, 2: 2, 3: 3, 4: 4, 5: 1, 6: 5}

# prefijo, nombre, categoría, unidad, costo, precio, grava IVA, stock final, mínimo, popularidad, (cant mín, máx), stock bajo
PRODUCTOS = [
    ("HER", "Martillo de uña 16 oz", 1, "unidad", 5.20, 8.50, True, 18, 5, 3, (1, 1)),
    ("HER", 'Destornillador plano 6"', 1, "unidad", 1.80, 3.20, True, 34, 8, 4, (1, 2)),
    ("HER", 'Destornillador estrella 6"', 1, "unidad", 1.80, 3.20, True, 29, 8, 4, (1, 2)),
    ("HER", 'Alicate universal 8"', 1, "unidad", 4.10, 6.90, True, 15, 5, 3, (1, 1)),
    ("HER", "Flexómetro 5 m", 1, "unidad", 2.60, 4.50, True, 22, 6, 4, (1, 1)),
    ("HER", 'Llave inglesa 10"', 1, "unidad", 6.30, 10.50, True, 11, 4, 2, (1, 1)),
    ("HER", "Sierra de arco", 1, "unidad", 5.80, 9.75, True, 9, 3, 1.5, (1, 1)),
    ("HER", 'Nivel de aluminio 24"', 1, "unidad", 6.90, 11.90, True, 8, 3, 1.2, (1, 1)),
    ("ELE", "Foco LED 9 W", 2, "unidad", 1.10, 2.25, True, 6, 15, 9, (1, 4), True),
    ("ELE", "Cable THHN #12", 2, "metro", 0.38, 0.65, True, 340, 100, 6, (5, 25)),
    ("ELE", "Tomacorriente doble", 2, "unidad", 1.40, 2.60, True, 41, 10, 5, (1, 3)),
    ("ELE", "Interruptor simple", 2, "unidad", 1.20, 2.30, True, 37, 10, 5, (1, 3)),
    ("ELE", "Cinta aislante 18 m", 2, "unidad", 0.55, 1.10, True, 5, 12, 7, (1, 2), True),
    ("ELE", "Extensión eléctrica 3 m", 2, "unidad", 3.20, 5.75, True, 14, 5, 2.5, (1, 1)),
    ("ELE", "Breaker 20 A", 2, "unidad", 4.80, 8.20, True, 2, 5, 2, (1, 2), True),
    ("PLO", 'Tubo PVC 1/2" x 6 m', 3, "unidad", 2.90, 4.80, True, 48, 12, 5, (1, 4)),
    ("PLO", 'Codo PVC 1/2"', 3, "unidad", 0.18, 0.40, True, 210, 50, 6, (2, 8)),
    ("PLO", 'Llave de paso 1/2"', 3, "unidad", 3.40, 5.90, True, 17, 5, 2.5, (1, 1)),
    ("PLO", 'Teflón 1/2"', 3, "unidad", 0.25, 0.60, True, 4, 20, 8, (1, 3), True),
    ("PLO", "Pegamento PVC 125 ml", 3, "unidad", 2.10, 3.75, True, 23, 6, 3.5, (1, 1)),
    ("PLO", "Grifo de lavabo", 3, "unidad", 9.80, 16.50, True, 7, 3, 1, (1, 1)),
    ("PLO", "Sifón flexible", 3, "unidad", 2.40, 4.30, True, 19, 5, 2, (1, 1)),
    ("PIN", "Pintura látex blanca (galón)", 4, "galón", 11.50, 18.90, True, 26, 8, 4, (1, 2)),
    ("PIN", "Esmalte negro 1/4 galón", 4, "unidad", 5.60, 9.40, True, 16, 5, 2, (1, 1)),
    ("PIN", 'Brocha 2"', 4, "unidad", 1.30, 2.60, True, 3, 10, 5, (1, 2), True),
    ("PIN", 'Rodillo 9"', 4, "unidad", 3.10, 5.50, True, 13, 5, 2.5, (1, 1)),
    ("PIN", "Diluyente 1 litro", 4, "unidad", 2.20, 3.90, True, 21, 6, 3, (1, 2)),
    ("PIN", "Lija #120", 4, "unidad", 0.22, 0.50, True, 140, 30, 5, (2, 6)),
    ("PIN", "Empaste interior 5 kg", 4, "unidad", 6.40, 10.90, True, 12, 4, 1.8, (1, 2)),
    ("TOR", 'Clavos 2"', 5, "libra", 0.85, 1.60, True, 95, 25, 6, (1, 4)),
    ("TOR", 'Tornillo drywall 1" (caja x100)', 5, "caja", 1.90, 3.40, True, 31, 8, 3.5, (1, 2)),
    ("TOR", "Taco fisher #8 (bolsa x50)", 5, "bolsa", 1.20, 2.30, True, 27, 8, 3.5, (1, 2)),
    ("TOR", 'Perno hexagonal 3/8"', 5, "unidad", 0.20, 0.45, True, 180, 40, 4, (2, 12)),
    ("TOR", 'Arandela plana 3/8"', 5, "unidad", 0.04, 0.10, True, 420, 80, 4, (4, 20)),
    ("TOR", "Silicona transparente 280 ml", 5, "unidad", 2.30, 4.20, True, 24, 6, 3, (1, 1)),
    ("JAR", "Semillas de césped 1 kg", 6, "unidad", 4.50, 7.20, False, 14, 4, 1.5, (1, 2)),
    ("JAR", "Fertilizante 10-30-10 2 kg", 6, "unidad", 3.80, 6.10, False, 19, 5, 2, (1, 2)),
    ("JAR", 'Machete 18"', 6, "unidad", 4.20, 7.50, False, 10, 3, 1.5, (1, 1)),
    ("JAR", "Manguera 15 m", 6, "unidad", 8.40, 13.90, True, 8, 3, 1.2, (1, 1)),
    ("JAR", "Pala cuadrada", 6, "unidad", 7.10, 11.80, False, 6, 2, 0.8, (1, 1)),
]

# Contraseña pública de las cuentas de prueba (se muestra en la pantalla de acceso; se guarda con argon2).
CLAVE_DEMO = "demo123"
USUARIOS = [
    ("admin", "Andrea Salazar", "admin"),
    ("cajero", "Luis Andrade", "cajero"),
    ("cajero2", "Paola Vera", "cajero"),
    ("supervisor", "Marcos Villacís", "supervisor"),
]

CONFIG_INICIAL = {
    "negocio": "Ferretería El Tornillo",
    "ruc": "0999999999001",
    "direccion": "Calle Ficticia 101 y Av. Demo, Guayaquil",
    "telefono": "04-000-0000",
    "mensajeTicket": "¡Gracias por su compra!",
    "iva": 15,
    "stockMinimo": 5,
    "descMaxCajero": 10,
    "fondoCaja": 50,
}

# Clientes ficticios. Las cédulas empiezan con 99, un código de provincia que no existe en Ecuador.
CLIENTES = [
    ("cedula", "9912345670", "María José Cevallos (ficticia)", "0990000101", "", "Urdesa Central, Guayaquil"),
    ("cedula", "9923456781", "Jorge Luis Paredes (ficticio)", "0990000102", "", "Alborada 6.ª etapa, Guayaquil"),
    ("cedula", "9934567892", "Ana Lucía Moreira (ficticia)", "0990000103", "ana.moreira@correo.example", "Sauces 8, Guayaquil"),
    ("cedula", "9945678903", "Pedro Antonio Zambrano (ficticio)", "0990000104", "", "Samanes 4, Guayaquil"),
    ("cedula", "9956789014", "Rosa Elena Villamar (ficticia)", "0990000105", "", "Kennedy Norte, Guayaquil"),
    ("cedula", "9967890125", "Carlos Andrés Quimí (ficticio)", "0990000106", "", "La Garzota, Guayaquil"),
    ("ruc", "9990000001001", "Constructora Demo Litoral S.A. (ficticia)", "042000107", "compras@constructora.example", "Av. Demo 200, Guayaquil"),
    ("ruc", "9990000002001", "Mantenimientos El Puerto Cía. Ltda. (ficticia)", "042000108", "pagos@elpuerto.example", "Calle Ficticia 45, Durán"),
    ("ruc", "9978901236001", "Taller Eléctrico Don Beto (ficticio)", "0990000109", "", "Mapasingue Este, Guayaquil"),
    ("pasaporte", "DEMO48213", "Valentina Rossi (ficticia)", "", "vrossi@correo.example", "Salinas"),
]


def mulberry32(semilla: int):
    """Mismo generador que en JavaScript, con aritmética de 32 bits."""
    estado = [semilla & 0xFFFFFFFF]
    M = 0xFFFFFFFF

    def imul(a: int, b: int) -> int:
        return (a * b) & M

    def rnd() -> float:
        a = (estado[0] + 0x6D2B79F5) & M
        estado[0] = a
        t = imul(a ^ (a >> 15), 1 | a)
        t = ((t + imul(t ^ (t >> 7), 61 | t)) & M) ^ t
        return ((t ^ (t >> 14)) & M) / 4294967296

    return rnd


def r2(x: float) -> float:
    """Igual que Math.round((x + EPSILON) * 100) / 100 en JavaScript."""
    return math.floor((x + EPS) * 100 + 0.5) / 100


def ean13(n: int) -> str:
    base = "200" + str(n).zfill(9)
    s = sum(int(base[i]) * (3 if i % 2 else 1) for i in range(12))
    return base + str((10 - (s % 10)) % 10)


def _totales(lineas: list[dict], iva: float) -> dict:
    sub0 = sub15 = desc = bruto = 0.0
    for lin in lineas:
        b = lin["cant"] * lin["precio"]
        d = b * lin["descPct"] / 100
        bruto += b
        desc += d
        if lin["grava"]:
            sub15 += b - d
        else:
            sub0 += b - d
    sub0, sub15 = r2(sub0), r2(sub15)
    v_iva = r2(sub15 * iva / 100)
    return {"bruto": r2(bruto), "descuento": r2(desc), "sub0": sub0, "sub15": sub15, "iva": v_iva,
            "total": r2(sub0 + sub15 + v_iva)}


def _dow_js(d: datetime) -> int:
    return (d.weekday() + 1) % 7  # domingo = 0, como Date.getDay()


@dataclass
class DatosSemilla:
    config: dict
    categorias: list[dict] = field(default_factory=list)
    proveedores: list[dict] = field(default_factory=list)
    productos: list[dict] = field(default_factory=list)
    clientes: list[dict] = field(default_factory=list)
    ventas: list[dict] = field(default_factory=list)
    compras: list[dict] = field(default_factory=list)
    kardex: list[dict] = field(default_factory=list)


def construir(ahora: datetime) -> DatosSemilla:
    """Devuelve los datos con identificadores locales (1, 2, 3…). `poblar` los traduce a los de la base."""
    rnd = mulberry32(20261113)

    def ri(a: int, b: int) -> int:
        return a + math.floor(rnd() * (b - a + 1))

    iva = CONFIG_INICIAL["iva"]
    ahora = ahora.astimezone(ZONA)

    productos = []
    for i, p in enumerate(PRODUCTOS):
        pref, nombre, cat, unidad, costo, precio, grava, stock_final, minimo = p[:9]
        n = sum(1 for q in PRODUCTOS[: i + 1] if q[0] == pref)
        productos.append({
            "id": i + 1, "sku": f"{pref}-{n:03d}", "codigo": ean13(i + 1), "nombre": nombre, "categoriaId": cat,
            "unidad": unidad, "costo": costo, "precio": precio, "grava": grava, "stock": stock_final,
            "minimo": minimo, "activo": True,
        })
    meta = [{"peso": p[9], "rango": p[10], "bajo": len(p) > 11 and p[11]} for p in PRODUCTOS]
    peso_total = sum(m["peso"] for m in meta)

    hoy = ahora.replace(hour=0, minute=0, second=0, microsecond=0)
    DIAS = 60
    ventas: list[dict] = []
    vendido_por_dia = [[0] * DIAS for _ in productos]

    def elegir(excluir: set[int]) -> int:
        for _ in range(20):
            x = rnd() * peso_total
            for i, m in enumerate(meta):
                x -= m["peso"]
                if x <= 0:
                    if i not in excluir:
                        return i
                    break
        return -1

    num = 0
    for d in range(DIAS - 1, -1, -1):
        dia = hoy - timedelta(days=d)
        idx = DIAS - 1 - d
        dow = _dow_js(dia)
        dom = dia.day
        ultimo = ((dia.replace(day=28) + timedelta(days=4)).replace(day=1) - timedelta(days=1)).day
        factor = {0: 0.6, 1: 0.95, 2: 1, 3: 1, 4: 1.05, 5: 1.2, 6: 1.5}[dow]
        if dom in (1, 2, 15, 16) or dom >= ultimo - 1:
            factor *= 1.35
        n = _redondear_js(18 * factor * (0.8 + rnd() * 0.4))
        apertura = 9 if dow == 0 else 8
        cierre = 14 if dow == 0 else 18.5
        horas = sorted(apertura + rnd() * (cierre - apertura) for _ in range(n))
        for h_dec in horas:
            fecha = dia.replace(hour=math.floor(h_dec), minute=math.floor((h_dec % 1) * 60), second=ri(0, 59))
            if fecha > ahora:
                continue
            n_lineas = 1 + math.floor(math.pow(rnd(), 1.6) * 4)
            usados: set[int] = set()
            lineas = []
            for _ in range(n_lineas):
                i = elegir(usados)
                if i < 0:
                    continue
                usados.add(i)
                p = productos[i]
                cant = ri(meta[i]["rango"][0], meta[i]["rango"][1])
                desc = (5 if rnd() < 0.6 else 10) if rnd() < 0.07 else 0
                lineas.append({"productoId": p["id"], "sku": p["sku"], "nombre": p["nombre"], "cant": cant,
                               "precio": p["precio"], "costo": p["costo"], "grava": p["grava"], "descPct": desc})
                vendido_por_dia[i][idx] += cant
            if not lineas:
                continue
            t = _totales(lineas, iva)
            r = rnd()
            pagos = {"efectivo": 0.0, "tarjeta": 0.0, "transferencia": 0.0}
            recibido = 0.0
            if r < 0.55:
                metodo = "efectivo"
                pagos["efectivo"] = t["total"]
                opciones = [t["total"], math.ceil(t["total"] / 5) * 5, math.ceil(t["total"] / 10) * 10,
                            math.ceil(t["total"] / 20) * 20]
                recibido = r2(opciones[ri(0, 3)])
            elif r < 0.8:
                metodo = "tarjeta"
                pagos["tarjeta"] = t["total"]
            elif r < 0.95:
                metodo = "transferencia"
                pagos["transferencia"] = t["total"]
            else:
                metodo = "mixto"
                pagos["tarjeta"] = r2(t["total"] / 2)
                pagos["efectivo"] = r2(t["total"] - pagos["tarjeta"])
                recibido = r2(math.ceil(pagos["efectivo"]))
            hora = fecha.hour + fecha.minute / 60
            usuario = 1 if rnd() < 0.1 else (2 if hora < 13.5 else 3)
            num += 1
            ventas.append({
                "id": num, "numero": num, "fecha": fecha, "usuarioId": usuario, "lineas": lineas,
                "descGlobalPct": 0, **t, "metodo": metodo, "pagos": pagos, "recibido": recibido,
                "vuelto": r2(recibido - pagos["efectivo"]) if metodo in ("efectivo", "mixto") else 0,
                "estado": "emitida", "anulacion": None, "clienteId": None,
            })

    # Una venta anulada de ejemplo (hace 3 días)
    objetivo = hoy - timedelta(days=3)
    anulada = next((v for v in ventas if v["fecha"] >= objetivo and len(v["lineas"]) == 2), None)
    if anulada:
        anulada["estado"] = "anulada"
        anulada["anulacion"] = {"motivo": "Cliente desistió de la compra", "usuarioId": 1,
                                "fecha": anulada["fecha"] + timedelta(minutes=12)}
        dia_venta = anulada["fecha"].replace(hour=0, minute=0, second=0)
        idx = DIAS - 1 - round((hoy - dia_venta).total_seconds() / 86400)
        for lin in anulada["lineas"]:
            vendido_por_dia[lin["productoId"] - 1][idx] -= lin["cant"]

    # Compras: cada proveedor dos veces, con ventanas que no se cruzan
    plan = [(54, 1), (47, 2), (40, 3), (33, 4), (26, 5), (19, 1), (12, 2), (5, 3)]
    compras = []
    for k, (dias_atras, prov) in enumerate(plan):
        fecha = (hoy - timedelta(days=dias_atras)).replace(hour=9, minute=15)
        idx = DIAS - 1 - dias_atras
        lineas = []
        for i, p in enumerate(productos):
            if PROV_POR_CATEGORIA[p["categoriaId"]] != prov or meta[i]["bajo"]:
                continue
            cant = math.floor(sum(vendido_por_dia[i][idx: idx + 14]) * 0.9)
            if cant <= 0:
                continue
            lineas.append({"productoId": p["id"], "nombre": p["nombre"], "cant": cant, "costo": p["costo"]})
        if not lineas:
            continue
        n = len(compras) + 1
        compras.append({"id": n, "numero": n, "fecha": fecha, "proveedorId": prov,
                        "factura": f"001-002-{4100 + k * 37:09d}", "lineas": lineas,
                        "total": r2(sum(x["cant"] * x["costo"] for x in lineas)), "usuarioId": 1})

    # Kardex: inventario inicial + compras + ventas + anulación, en orden cronológico
    inicio = (hoy - timedelta(days=DIAS)).replace(hour=8)
    eventos = []
    for c in compras:
        for lin in c["lineas"]:
            eventos.append({"fecha": c["fecha"], "productoId": lin["productoId"], "tipo": "entrada",
                            "ref": f"Compra C-{c['numero']:05d}", "cant": lin["cant"], "costo": lin["costo"],
                            "usuarioId": 1, "motivo": ""})
    for v in ventas:
        for lin in v["lineas"]:
            eventos.append({"fecha": v["fecha"], "productoId": lin["productoId"], "tipo": "salida",
                            "ref": f"Venta V-{v['numero']:06d}", "cant": -lin["cant"], "costo": lin["costo"],
                            "usuarioId": v["usuarioId"], "motivo": ""})
            if v["estado"] == "anulada":
                eventos.append({"fecha": v["anulacion"]["fecha"], "productoId": lin["productoId"],
                                "tipo": "entrada", "ref": f"Anulación V-{v['numero']:06d}", "cant": lin["cant"],
                                "costo": lin["costo"], "usuarioId": 1, "motivo": v["anulacion"]["motivo"]})
    eventos.sort(key=lambda e: e["fecha"])

    iniciales = []
    for p in productos:
        saldo = minimo = 0
        for e in eventos:
            if e["productoId"] == p["id"]:
                saldo += e["cant"]
                minimo = min(minimo, saldo)
        iniciales.append(max(p["stock"] - saldo, -minimo))

    kardex = []
    saldos = {}
    for i, p in enumerate(productos):
        saldos[p["id"]] = iniciales[i]
        kardex.append({"fecha": inicio, "productoId": p["id"], "tipo": "entrada", "ref": "Inventario inicial",
                       "cant": iniciales[i], "saldo": iniciales[i], "costo": p["costo"], "usuarioId": 1,
                       "motivo": ""})
    for e in eventos:
        saldos[e["productoId"]] += e["cant"]
        kardex.append({**e, "saldo": saldos[e["productoId"]]})
    for p in productos:
        p["stock"] = saldos[p["id"]]

    # Clientes y facturas a su nombre: generador aparte para no alterar la secuencia original.
    rc = mulberry32(20261209)
    clientes = [
        {"id": i + 1, "tipoId": c[0], "identificacion": c[1], "nombre": c[2], "telefono": c[3], "email": c[4],
         "direccion": c[5]}
        for i, c in enumerate(CLIENTES)
    ]
    for v in ventas:
        if rc() < (0.35 if v["total"] >= 25 else 0.12):
            v["clienteId"] = 1 + math.floor(rc() * len(clientes))

    return DatosSemilla(
        config=dict(CONFIG_INICIAL),
        categorias=[{"id": i + 1, "nombre": c[0], "descripcion": c[1]} for i, c in enumerate(CATEGORIAS)],
        proveedores=[{"id": i + 1, "nombre": p[0], "ruc": p[1], "telefono": p[2], "email": p[3], "contacto": p[4]}
                     for i, p in enumerate(PROVEEDORES)],
        productos=productos, clientes=clientes, ventas=ventas, compras=compras, kardex=kardex,
    )


def _redondear_js(x: float) -> int:
    return math.floor(x + 0.5)
