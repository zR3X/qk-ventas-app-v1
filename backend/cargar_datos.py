import sys
sys.path.append('.')

import pandas as pd
from database import SessionLocal, engine, Base
from app.models.models import *

Base.metadata.create_all(bind=engine)

db = SessionLocal()

# Clientes y puntos de entrega desde YSD549
df_ysd = pd.read_excel('Precios_exworks_v1_.xls', sheet_name='YSD549', engine='xlrd')
print(f"YSD549: {len(df_ysd)} filas")

clientes_nuevos = 0
puntos_nuevos = 0
clientes_vistos = set()
puntos_vistos = set()

for _, row in df_ysd.iterrows():
    sold_to = str(row.get('Sold-to', '')).strip()
    sold_to_nombre = str(row.get('Sold-to Name', '')).strip()
    ship_to = str(row.get('Ship-to', '')).strip()
    ship_to_nombre = str(row.get('Ship-to Name', '')).strip()

    if not sold_to or sold_to == 'nan':
        continue

    cliente = db.query(Cliente).filter(Cliente.sold_to_party == sold_to).first()
    if not cliente and sold_to not in clientes_vistos:
        clientes_vistos.add(sold_to)
        cliente = Cliente(sold_to_party=sold_to, nombre=sold_to_nombre or sold_to)
        db.add(cliente)
        try:
            db.flush()
            clientes_nuevos += 1
        except Exception:
            db.rollback()
            cliente = db.query(Cliente).filter(Cliente.sold_to_party == sold_to).first()

    if ship_to and ship_to != 'nan' and ship_to not in puntos_vistos:
        puntos_vistos.add(ship_to)
        punto = db.query(PuntoEntrega).filter(PuntoEntrega.ship_to == ship_to).first()
        if not punto and cliente:
            try:
                db.add(PuntoEntrega(ship_to=ship_to, nombre=ship_to_nombre or ship_to, fk_cliente=cliente.id))
                db.flush()
                puntos_nuevos += 1
            except Exception:
                db.rollback()

db.commit()
print(f"Clientes: {clientes_nuevos}, Puntos entrega: {puntos_nuevos}")

# Materiales desde Simulacion
df_sim = pd.read_excel('Precios_exworks_v1_.xls', sheet_name='Simulacion', engine='xlrd', header=8)
df_sim = df_sim.dropna(subset=[df_sim.columns[0]])
print(f"Simulacion: {len(df_sim)} filas")

materiales_nuevos = 0
materiales_vistos = set()

for _, row in df_sim.iterrows():
    codigo = str(row.iloc[1]).strip() if pd.notna(row.iloc[1]) else None
    if not codigo or codigo == 'nan' or codigo in materiales_vistos:
        continue
    materiales_vistos.add(codigo)
    if not db.query(Material).filter(Material.codigo_sap == codigo).first():
        try:
            db.add(Material(
                codigo_sap=codigo,
                nombre=str(row.iloc[2]) if pd.notna(row.iloc[2]) else codigo,
                unidad_medida=str(row.iloc[8]) if pd.notna(row.iloc[8]) else 'KG',
            ))
            db.flush()
            materiales_nuevos += 1
        except Exception:
            db.rollback()

db.commit()
print(f"Materiales: {materiales_nuevos}")

# YSD549
nuevos_ysd = 0
omitidos_ysd = 0
llaves_vistas = set()

for _, row in df_ysd.iterrows():
    llave = str(row.get('llave', '')).strip()
    if not llave or llave == 'nan' or llave in llaves_vistas:
        omitidos_ysd += 1
        continue
    llaves_vistas.add(llave)
    if db.query(Ysd549).filter(Ysd549.llave_sap == llave).first():
        omitidos_ysd += 1
        continue
    try:
        db.add(Ysd549(
            llave_sap=llave,
            ship_to_raw=str(row.get('Ship-to', '')),
            ship_to_nombre=str(row.get('Ship-to Name', '')),
            sold_to_raw=str(row.get('Sold-to', '')),
            sold_to_nombre=str(row.get('Sold-to Name', '')),
            material_raw=str(row.get('Material', '')),
            material_texto=str(row.get('Material Text', '')),
            zc56=float(row['ZC56']) if pd.notna(row.get('ZC56')) else None,
            canal_distribucion=str(row.get('Distribution Channel', '')),
            moneda=str(row.get('Currency', '')),
            cargado_por=1
        ))
        db.flush()
        nuevos_ysd += 1
    except Exception:
        db.rollback()
        omitidos_ysd += 1

db.commit()
db.close()
print(f"YSD549 nuevos: {nuevos_ysd}, omitidos: {omitidos_ysd}")
print("¡Datos cargados exitosamente!")