"""Cálculos de dinero. Replican exactamente las reglas de redondeo de la pantalla (js/domain.js), así el
total que ve el cajero antes de cobrar es el mismo que registra el servidor."""
import math

EPS = 2.220446049250313e-16


def r2(x: float) -> float:
    return math.floor((float(x) + EPS) * 100 + 0.5) / 100


def costo_promedio(stock_actual: float, costo_actual: float, cant: float, costo_nuevo: float) -> float:
    base = max(stock_actual, 0)
    if base + cant <= 0:
        return costo_nuevo
    return math.floor(((base * costo_actual + cant * costo_nuevo) / (base + cant)) * 10000 + 0.5) / 10000


def totales(lineas: list[dict], desc_global_pct: float, iva_pct: float) -> dict:
    """lineas: [{cant, precio, grava, descPct}]. Misma fórmula que calcularTotales() en la pantalla."""
    tasa = iva_pct / 100
    bruto = descuento = sub0 = sub_iva = 0.0
    for lin in lineas:
        b = lin["cant"] * lin["precio"]
        d_linea = b * (lin["descPct"] or 0) / 100
        d_global = (b - d_linea) * (desc_global_pct or 0) / 100
        neto = b - d_linea - d_global
        bruto += b
        descuento += d_linea + d_global
        if lin["grava"]:
            sub_iva += neto
        else:
            sub0 += neto
    sub0, sub_iva = r2(sub0), r2(sub_iva)
    iva = r2(sub_iva * tasa)
    return {"bruto": r2(bruto), "descuento": r2(descuento), "sub0": sub0, "sub15": sub_iva, "iva": iva,
            "total": r2(sub0 + sub_iva + iva)}
