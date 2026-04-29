from sqlalchemy.orm import Session
from sqlalchemy import text
from decimal import Decimal
from typing import Optional

def obtener_tipo_cambio(db: Session, periodo: str, moneda: str) -> Decimal:
    result = db.execute(
        text("SELECT tasa FROM tipo_cambio WHERE periodo = :periodo AND moneda = :moneda"),
        {"periodo": periodo, "moneda": moneda}
    ).fetchone()
    if result:
        return Decimal(str(result[0]))
    defaults = {"MXN": Decimal("1"), "USD": Decimal("17.7"), "EUR": Decimal("20.5"), "YEN": Decimal("0.12")}
    return defaults.get(moneda, Decimal("1"))

def obtener_costo_variable(db: Session, codigo_material: str, codigo_planta: str) -> Optional[Decimal]:
    result = db.execute(
        text("""
            SELECT costo_variable_esperado
            FROM simulacion
            WHERE llave_sap = :llave
            ORDER BY created_at DESC LIMIT 1
        """),
        {"llave": f"{codigo_material}{codigo_planta}"}
    ).fetchone()
    if result and result[0]:
        return Decimal(str(result[0]))
    return None

def obtener_datos_ysd549(db: Session, ship_to: str, material: str):
    llave = f"{ship_to}{material}"
    result = db.execute(
        text("SELECT zc56, canal_distribucion, moneda FROM ysd549 WHERE llave_sap = :llave LIMIT 1"),
        {"llave": llave}
    ).fetchone()
    return result

def calcular_precios(precio_base: Decimal, moneda_base: str, periodo: str, db: Session) -> dict:
    tc_mxn = obtener_tipo_cambio(db, periodo, "MXN")
    tc_usd = obtener_tipo_cambio(db, periodo, "USD")
    tc_eur = obtener_tipo_cambio(db, periodo, "EUR")
    tc_yen = obtener_tipo_cambio(db, periodo, "YEN")

    tc_base = {"MXN": tc_mxn, "USD": tc_usd, "EUR": tc_eur, "YEN": tc_yen}.get(moneda_base, Decimal("1"))
    precio_en_mxn = precio_base * tc_base

    return {
        "precio_exworks_mxn": precio_en_mxn,
        "precio_exworks_usd": precio_en_mxn / tc_usd if tc_usd else None,
        "precio_exworks_eur": precio_en_mxn / tc_eur if tc_eur else None,
        "precio_exworks_yen": precio_en_mxn / tc_yen if tc_yen else None,
    }

def calcular_utilidades(precio_venta: Decimal, costo_variable: Decimal, ganancia_minima_pct: Optional[Decimal]) -> dict:
    if not precio_venta or not costo_variable:
        return {
            "utilidad_actual": None,
            "porcentaje_ganancia": None,
            "utilidad_costo_variable": Decimal("0")
        }
    utilidad = precio_venta - costo_variable
    pct = (utilidad * 100 / precio_venta) if precio_venta else Decimal("0")
    try:
        utilidad_cv = costo_variable * (ganancia_minima_pct or Decimal("0"))
    except Exception:
        utilidad_cv = Decimal("0")
    return {
        "utilidad_actual": utilidad,
        "porcentaje_ganancia": pct,
        "utilidad_costo_variable": utilidad_cv
    }