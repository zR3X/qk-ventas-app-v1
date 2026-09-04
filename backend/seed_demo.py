"""
seed_demo.py -- Datos de ejemplo para probar Tendencias y Movimientos de Precios
Ejecutar: python -X utf8 seed_demo.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))

from database import engine, Base, SessionLocal
from app.models.models import *
from sqlalchemy import text
from datetime import datetime, timedelta
from decimal import Decimal

# -- Crear tablas faltantes --------------------------------------------------
Base.metadata.create_all(bind=engine)
print("OK Tablas creadas/verificadas")

db = SessionLocal()

try:
    # -- IDs base ------------------------------------------------------------
    admin    = db.query(Usuario).filter(Usuario.email.in_(["admin", "admin@kao.com"])).first()
    vendedor = db.query(Usuario).filter(Usuario.rol   == RolUsuario.vendedor).first()

    if not admin:
        print("ERROR: No existe usuario admin. Inicia el backend primero.")
        sys.exit(1)

    uid_admin    = admin.id
    uid_vendedor = vendedor.id if vendedor else admin.id

    # Tomamos clientes y materiales reales de la BD
    clientes   = db.query(Cliente).filter(Cliente.id.in_([1, 2, 3, 4])).all()
    materiales = db.query(Material).filter(Material.id.in_([1, 2, 3])).all()
    punto      = db.query(PuntoEntrega).first()

    if not clientes or not materiales or not punto:
        print("ERROR: Faltan clientes, materiales o puntos de entrega en la BD")
        sys.exit(1)

    c1, c2, c3, c4 = clientes
    mat1, mat2, mat3 = materiales

    # -- Tipos de cambio para periodos anteriores ----------------------------
    tipos_existentes = {
        (tc.periodo, tc.moneda)
        for tc in db.query(TipoCambio).all()
    }
    tasas_por_periodo = {
        "Ene 2026": {"USD": 17.2, "EUR": 19.8, "YEN": 0.115, "MXN": 1.0},
        "Feb 2026": {"USD": 17.5, "EUR": 20.1, "YEN": 0.118, "MXN": 1.0},
        "Mar 2026": {"USD": 17.7, "EUR": 20.5, "YEN": 0.120, "MXN": 1.0},
    }
    for periodo, monedas in tasas_por_periodo.items():
        for moneda, tasa in monedas.items():
            if (periodo, moneda) not in tipos_existentes:
                db.add(TipoCambio(
                    periodo=periodo, moneda=moneda,
                    tasa=Decimal(str(tasa)), cargado_por=uid_admin
                ))
    db.flush()
    print("OK Tipos de cambio verificados")

    # -- Helpers -------------------------------------------------------------
    tasa_usd = Decimal("17.7")
    tasa_eur = Decimal("20.5")
    tasa_yen = Decimal("0.12")

    def make_reg(cliente, material, precio_mxn, p_inicio, p_fin, status=StatusPrecio.aprobado):
        existente = db.query(TablaGeneral).filter(
            TablaGeneral.fk_cliente  == cliente.id,
            TablaGeneral.fk_material == material.id,
            TablaGeneral.periodo_inicio == p_inicio,
        ).first()
        if existente:
            return existente
        precio    = Decimal(str(precio_mxn))
        costo_var = Decimal("8500") if material.id == 1 else Decimal("12000") if material.id == 2 else Decimal("6800")
        utilidad  = precio - costo_var
        pct_gan   = (utilidad / precio * 100).quantize(Decimal("0.01"))
        r = TablaGeneral(
            fk_vendedor        = uid_vendedor,
            fk_cliente         = cliente.id,
            fk_punto_entrega   = punto.id,
            fk_material        = material.id,
            ganancia_minima_pct= material.ganancia_minima_pct or Decimal("15"),
            moneda_base        = "MXN",
            precio_base        = precio,
            precio_exworks_mxn = precio,
            precio_exworks_usd = (precio / tasa_usd).quantize(Decimal("0.0001")),
            precio_exworks_eur = (precio / tasa_eur).quantize(Decimal("0.0001")),
            precio_exworks_yen = (precio / tasa_yen).quantize(Decimal("0.0001")),
            costo_flete        = Decimal("500"),
            periodo_inicio     = p_inicio,
            periodo_fin        = p_fin,
            costo_variable     = costo_var,
            precio_venta       = precio,
            utilidad_actual    = utilidad,
            porcentaje_ganancia= pct_gan,
            llave_completa     = f"{punto.ship_to or ''}{material.codigo_sap}",
            status             = status,
            creado_por         = uid_admin,
            aprobado_por       = uid_admin if status == StatusPrecio.aprobado else None,
        )
        db.add(r)
        db.flush()
        return r

    def add_hist(reg, precio_mxn, tipo, uid, dias_atras, notas=None):
        p = Decimal(str(precio_mxn))
        h = PrecioHistorial(
            fk_tabla_general   = reg.id,
            fk_cliente         = reg.fk_cliente,
            fk_material        = reg.fk_material,
            tipo               = tipo,
            precio_base        = p,
            moneda_base        = "MXN",
            precio_exworks_mxn = p,
            notas              = notas,
            fk_usuario         = uid,
        )
        db.add(h)
        db.flush()
        # Retrofechar via SQL directo (server_default no se puede pisar con ORM)
        fecha = datetime.utcnow() - timedelta(days=dias_atras)
        db.execute(
            text("UPDATE precio_historial SET created_at = :dt WHERE id = :id"),
            {"dt": fecha, "id": h.id}
        )
        return h

    # ========================================================================
    # ESCENARIO 1: AKYPO RO 90 -- 3 clientes, tendencia ascendente
    # ========================================================================
    r1 = make_reg(c1, mat1, 14500, "Ene 2026", "Jun 2026")
    add_hist(r1, 13800, "creacion",     uid_admin,    90, "Precio inicial enero")
    add_hist(r1, 13800, "revision",     uid_admin,    75, "Mercado estable, sin cambios")
    add_hist(r1, 14200, "actualizacion",uid_admin,    60, "Ajuste por inflacion de insumos")
    add_hist(r1, 14200, "revision",     uid_admin,    45, "Revision mensual OK")
    add_hist(r1, 14500, "actualizacion",uid_admin,    15, "Incremento por alza en materia prima")

    r2 = make_reg(c2, mat1, 15200, "Ene 2026", "Jun 2026")
    add_hist(r2, 14000, "creacion",     uid_admin,    88, "Precio inicial")
    add_hist(r2, 14600, "actualizacion",uid_admin,    65, "Negociacion contrato anual")
    add_hist(r2, 14900, "actualizacion",uid_admin,    40, "Ajuste trimestral")
    add_hist(r2, 15200, "actualizacion",uid_admin,    10, "Precio vigente")

    r3 = make_reg(c3, mat1, 13900, "Ene 2026", "Jun 2026")
    add_hist(r3, 14100, "creacion",     uid_admin,    85, "Precio inicial")
    add_hist(r3, 14100, "revision",     uid_admin,    70, "Sin cambio")
    add_hist(r3, 13600, "actualizacion",uid_admin,    50, "Descuento por volumen acordado")
    add_hist(r3, 13900, "actualizacion",uid_admin,    20, "Recuperacion parcial de precio")
    add_hist(r3, 13900, "revision",     uid_admin,     5, "Precio confirmado siguiente periodo")

    print(f"OK Material 1 ({mat1.nombre[:35]}) -- 3 clientes")

    # ========================================================================
    # ESCENARIO 2: EMAL 270S -- 2 clientes, tendencia mixta
    # ========================================================================
    r4 = make_reg(c1, mat2, 18500, "Feb 2026", "Jul 2026")
    add_hist(r4, 20000, "creacion",     uid_vendedor, 70, "Precio inicial licitacion")
    add_hist(r4, 19500, "actualizacion",uid_admin,    55, "Descuento para ganar contrato")
    add_hist(r4, 19000, "actualizacion",uid_admin,    40, "Competencia agresiva en mercado")
    add_hist(r4, 18500, "actualizacion",uid_admin,    20, "Precio minimo acordado con direccion")

    r5 = make_reg(c4, mat2, 21000, "Feb 2026", "Jul 2026")
    add_hist(r5, 19800, "creacion",     uid_admin,    68, "Precio inicial")
    add_hist(r5, 20500, "actualizacion",uid_admin,    45, "Ajuste por tipo de cambio USD")
    add_hist(r5, 21000, "actualizacion",uid_admin,    18, "Precio final cerrado")

    print(f"OK Material 2 ({mat2.nombre[:35]}) -- 2 clientes")

    # ========================================================================
    # ESCENARIO 3: EMAL 229B -- 2 clientes, estados pendiente/borrador
    # ========================================================================
    r6 = make_reg(c2, mat3, 11200, "Mar 2026", "Aug 2026", StatusPrecio.pendiente)
    add_hist(r6, 11200, "creacion", uid_vendedor, 5, "Nueva combinacion enviada a revision")

    r7 = make_reg(c3, mat3, 10800, "Mar 2026", "Aug 2026", StatusPrecio.borrador)
    add_hist(r7, 10800, "creacion", uid_vendedor, 2, "Borrador inicial")

    print(f"OK Material 3 ({mat3.nombre[:35]}) -- 2 clientes")

    db.commit()

    total_regs = db.query(TablaGeneral).count()
    total_hist = db.query(PrecioHistorial).count()
    print(f"\nDATOS INSERTADOS:")
    print(f"  {total_regs} combinaciones en tabla_general")
    print(f"  {total_hist} entradas en precio_historial")

except Exception as e:
    db.rollback()
    print(f"ERROR: {e}")
    import traceback; traceback.print_exc()
finally:
    db.close()
