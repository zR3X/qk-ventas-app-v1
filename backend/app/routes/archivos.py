from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from database import get_db
from app.models.models import Usuario, RolUsuario, Ysd549, Simulacion
from app.services.deps import get_current_user, require_rol
from app.services.audit import registrar_auditoria
import pandas as pd
import io

router = APIRouter(prefix="/api/archivos", tags=["archivos"])


@router.post("/simulacion-debug")
def debug_simulacion(
    file: UploadFile = File(...),
):
    """Muestra las primeras 3 filas y nombres de columna tal como las lee pandas."""
    contenido = file.file.read()
    resultados = {}
    for h in [7, 8, 9, 10]:
        try:
            df = pd.read_excel(io.BytesIO(contenido), sheet_name='Simulacion', engine='xlrd', header=h)
            df2 = df.dropna(subset=[df.columns[0]])
            first = df2.head(3)
            resultados[f"header={h}"] = {
                "columnas": [str(c) for c in df.columns.tolist()],
                "filas": [
                    {str(k): str(v) for k, v in zip(range(len(row)), row.values)}
                    for _, row in first.iterrows()
                ]
            }
        except Exception as e:
            resultados[f"header={h}"] = {"error": str(e)}
    return resultados


@router.post("/ysd549")
def cargar_ysd549(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.actualizador_precio, RolUsuario.administrador))
):
    contenido = file.file.read()
    try:
        df = pd.read_excel(io.BytesIO(contenido), sheet_name='YSD549', engine='xlrd')
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error leyendo archivo: {str(e)}")

    nuevos = 0
    omitidos = 0
    llaves_vistas = set()

    for _, row in df.iterrows():
        llave = str(row.get('llave', '')).strip()
        if not llave or llave == 'nan' or llave in llaves_vistas:
            omitidos += 1
            continue
        llaves_vistas.add(llave)

        existente = db.query(Ysd549).filter(Ysd549.llave_sap == llave).first()
        if existente:
            omitidos += 1
            continue

        try:
            registro = Ysd549(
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
                cargado_por=current_user.id
            )
            db.add(registro)
            db.flush()
            nuevos += 1
        except Exception:
            db.rollback()
            omitidos += 1

    registrar_auditoria(db, current_user.id, "crear", "ysd549", None,
        f"Archivo YSD549 cargado: {nuevos} nuevos, {omitidos} omitidos")
    db.commit()
    return {"mensaje": "YSD549 procesado", "nuevos": nuevos, "omitidos": omitidos}

@router.post("/simulacion")
def cargar_simulacion(
    file: UploadFile = File(...),
    periodo: str = "Mar 2026",
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.actualizador_simulacion, RolUsuario.administrador))
):
    contenido = file.file.read()
    try:
        # header=7 → Excel row 8 as header (merged category row).
        # Col 0: pre-calculated llave (material+plant) from Excel formula
        # Col 1: material code | Col 2: description | Col 7: plant
        # Col 9: Total Stock | Col 14: Variable Cost Expected | Col 15: Full Cost Expected
        df = pd.read_excel(io.BytesIO(contenido), sheet_name='Simulacion', engine='xlrd', header=7)
        df = df.dropna(subset=[df.columns[0]])
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error leyendo archivo: {str(e)}")

    def sf(val):
        try:
            return float(val) if pd.notna(val) else 0.0
        except:
            return 0.0

    nuevos = 0
    omitidos = 0

    for _, row in df.iterrows():
        # iloc[0] = llave pre-calculada en Excel (material_code + plant_code)
        llave = str(row.iloc[0]).strip()
        if not llave or llave == 'nan':
            continue

        material_code = str(row.iloc[1]).strip() if pd.notna(row.iloc[1]) else ''
        planta_code   = str(row.iloc[7]).strip() if pd.notna(row.iloc[7]) else ''

        # Saltar filas que no son datos reales (ej. fila de encabezados internos)
        try:
            float(llave[0])  # la llave empieza con un dígito si es real
        except (ValueError, IndexError):
            continue

        existente = db.query(Simulacion).filter(
            Simulacion.llave_sap == llave,
            Simulacion.periodo == periodo
        ).first()
        if existente:
            omitidos += 1
            continue

        try:
            registro = Simulacion(
                llave_sap=llave,
                material_raw=material_code or None,
                material_descripcion=str(row.iloc[2]) if pd.notna(row.iloc[2]) else None,
                planta_raw=planta_code or None,
                periodo=periodo,
                total_stock=sf(row.iloc[9]),               # Col 9:  Total Stock
                costo_variable_esperado=sf(row.iloc[14]),  # Col 14: Variable Cost (Expected Purchase Price)
                costo_total_esperado=sf(row.iloc[15]),     # Col 15: Full Cost (Expected Purchase Price)
                cargado_por=current_user.id
            )
            db.add(registro)
            db.flush()
            nuevos += 1
        except Exception:
            db.rollback()
            omitidos += 1

    registrar_auditoria(db, current_user.id, "crear", "simulacion", None,
        f"Archivo Simulación cargado para {periodo}: {nuevos} nuevos, {omitidos} omitidos")
    db.commit()
    return {"mensaje": "Simulación procesada", "periodo": periodo, "nuevos": nuevos, "omitidos": omitidos}


@router.get("/simulacion-info")
def simulacion_info(
    material_codigo: str,
    planta_codigo: str,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    llave = f"{material_codigo}{planta_codigo}"
    registro = (
        db.query(Simulacion)
        .filter(Simulacion.llave_sap == llave)
        .order_by(Simulacion.created_at.desc())
        .first()
    )
    if not registro:
        return None
    return {
        "costo_variable": float(registro.costo_variable_esperado) if registro.costo_variable_esperado else None,
        "fecha_carga": registro.created_at.isoformat() if registro.created_at else None,
        "periodo": registro.periodo,
    }