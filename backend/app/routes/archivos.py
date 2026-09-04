from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from typing import Optional
from database import get_db
from app.models.models import Usuario, RolUsuario, Ysd549, Ysd499, Simulacion
from app.services.deps import get_current_user, require_rol
from app.services.audit import registrar_auditoria
import pandas as pd
import io

router = APIRouter(prefix="/api/archivos", tags=["archivos"])


def _excel_engine(filename: Optional[str]) -> str:
    name = (filename or "").lower()
    if name.endswith((".xlsx", ".xlsm")):
        return "openpyxl"
    return "xlrd"


def _looks_like_xlsx(contenido: bytes) -> bool:
    return len(contenido) >= 2 and contenido[:2] == b"PK"


def _looks_like_xls(contenido: bytes) -> bool:
    # OLE Compound Document signature (real .xls)
    return len(contenido) >= 8 and contenido[:8] == b"\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1"


def _read_delimited(contenido: bytes, **kwargs) -> pd.DataFrame:
    """Lee TSV/CSV exportados desde SAP con extensión .xls falsa."""
    kwargs.pop("sheet_name", None)
    sample = contenido[:8192]
    text = sample.decode("utf-8", errors="replace")
    if "\t" in text:
        sep = "\t"
    elif text.count(";") >= text.count(","):
        sep = ";"
    else:
        sep = ","

    for encoding in ("utf-8-sig", "utf-8", "latin-1", "cp1252"):
        try:
            return pd.read_csv(
                io.BytesIO(contenido),
                sep=sep,
                encoding=encoding,
                dtype=str,
                **{k: v for k, v in kwargs.items() if k in ("header", "names", "skiprows")},
            )
        except Exception:
            continue

    return pd.read_csv(io.BytesIO(contenido), sep=sep, encoding="latin-1", dtype=str)


def _read_excel(contenido: bytes, filename: Optional[str], **kwargs):
    name = (filename or "").lower()

    if name.endswith((".csv", ".txt", ".tsv")) or (
        not _looks_like_xlsx(contenido) and not _looks_like_xls(contenido)
    ):
        # Muchos exports SAP llegan como texto con extensión .xls
        return _read_delimited(contenido, **kwargs)

    if _looks_like_xlsx(contenido) or name.endswith((".xlsx", ".xlsm")):
        return pd.read_excel(io.BytesIO(contenido), engine="openpyxl", **kwargs)

    return pd.read_excel(io.BytesIO(contenido), engine="xlrd", **kwargs)


@router.post("/simulacion-debug")
def debug_simulacion(
    file: UploadFile = File(...),
):
    """Muestra las primeras 3 filas y nombres de columna tal como las lee pandas."""
    contenido = file.file.read()
    resultados = {}
    for h in [7, 8, 9, 10]:
        try:
            df = _read_excel(contenido, file.filename, sheet_name=0, header=h)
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


@router.get("/ysd549")
def listar_ysd549(
    q:       Optional[str] = None,
    page:    int = 1,
    limit:   int = 50,
    sort_by: Optional[str] = None,
    sort_dir: Optional[str] = "asc",
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    from sqlalchemy import asc, desc, or_

    query = db.query(Ysd549)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(or_(
            Ysd549.llave_sap.ilike(like),
            Ysd549.ship_to_raw.ilike(like),
            Ysd549.ship_to_nombre.ilike(like),
            Ysd549.sold_to_raw.ilike(like),
            Ysd549.sold_to_nombre.ilike(like),
            Ysd549.material_raw.ilike(like),
            Ysd549.material_texto.ilike(like),
            Ysd549.moneda.ilike(like),
        ))

    sort_cols = {
        "llave_sap": Ysd549.llave_sap,
        "ship_to_raw": Ysd549.ship_to_raw,
        "ship_to_nombre": Ysd549.ship_to_nombre,
        "sold_to_raw": Ysd549.sold_to_raw,
        "sold_to_nombre": Ysd549.sold_to_nombre,
        "material_raw": Ysd549.material_raw,
        "material_texto": Ysd549.material_texto,
        "zc56": Ysd549.zc56,
        "canal_distribucion": Ysd549.canal_distribucion,
        "moneda": Ysd549.moneda,
        "created_at": Ysd549.created_at,
    }
    col = sort_cols.get(sort_by or "", Ysd549.material_texto)
    direction = desc if sort_dir == "desc" else asc
    query = query.order_by(direction(col))

    total = query.count()
    paginas = max(1, (total + limit - 1) // limit)
    page = max(1, min(page, paginas))
    rows = query.offset((page - 1) * limit).limit(limit).all()

    return {
        "registros": [
            {
                "id": r.id,
                "llave_sap": r.llave_sap,
                "ship_to_raw": r.ship_to_raw,
                "ship_to_nombre": r.ship_to_nombre,
                "sold_to_raw": r.sold_to_raw,
                "sold_to_nombre": r.sold_to_nombre,
                "material_raw": r.material_raw,
                "material_texto": r.material_texto,
                "zc56": float(r.zc56) if r.zc56 is not None else None,
                "canal_distribucion": r.canal_distribucion,
                "moneda": r.moneda,
                "fecha_carga": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
        "total": total,
        "paginas": paginas,
        "pagina": page,
        "limit": limit,
    }


@router.post("/ysd549")
def cargar_ysd549(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.actualizador_precio, RolUsuario.administrador))
):
    contenido = file.file.read()
    try:
        df = _read_excel(contenido, file.filename, sheet_name='YSD549')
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
                ship_to_raw=str(row.get('Ship-to', '')).strip(),
                ship_to_nombre=str(row.get('Ship-to Name', '')).strip(),
                sold_to_raw=str(row.get('Sold-to', '')).strip(),
                sold_to_nombre=str(row.get('Sold-to Name', '')).strip(),
                material_raw=str(row.get('Material', '')).strip(),
                material_texto=str(row.get('Material Text', '')).strip(),
                zc56=float(row['ZC56']) if pd.notna(row.get('ZC56')) else None,
                canal_distribucion=str(row.get('Distribution Channel', '')).strip(),
                moneda=str(row.get('Currency', '')).strip(),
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
    from app.services.vendedor_ysd import invalidate_alcance_cache
    invalidate_alcance_cache()
    return {"mensaje": "YSD549 procesado", "nuevos": nuevos, "omitidos": omitidos}


def _ysd499_cell(row, *names) -> Optional[str]:
    for name in names:
        if name not in row.index:
            continue
        val = row.get(name)
        if pd.isna(val):
            return None
        s = str(val).strip()
        if not s or s.lower() == "nan":
            return None
        if s.endswith(".0") and s[:-2].isdigit():
            s = s[:-2]
        return s
    return None


@router.get("/ysd499")
def listar_ysd499(
    q:       Optional[str] = None,
    estado:  Optional[str] = None,
    page:    int = 1,
    limit:   int = 50,
    sort_by: Optional[str] = None,
    sort_dir: Optional[str] = "asc",
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    from sqlalchemy import asc, desc, or_, func, and_

    query = db.query(Ysd499)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(or_(
            Ysd499.llave_sap.ilike(like),
            Ysd499.sales_org.ilike(like),
            Ysd499.partner_func.ilike(like),
            Ysd499.customer.ilike(like),
            Ysd499.customer_desc.ilike(like),
            Ysd499.material_raw.ilike(like),
            Ysd499.material_desc.ilike(like),
            Ysd499.sbu.ilike(like),
            Ysd499.business_field.ilike(like),
            Ysd499.source_plant.ilike(like),
            Ysd499.personnel_no.ilike(like),
            Ysd499.name_of_emp.ilike(like),
        ))

    # Conteos globales del filtro de búsqueda (antes de filtrar por estado)
    total_all = query.count()
    eliminados = query.filter(func.upper(func.trim(Ysd499.del_flag)) == "X").count()
    disponibles = max(0, total_all - eliminados)

    estado_norm = (estado or "todos").strip().lower()
    if estado_norm == "eliminados":
        query = query.filter(func.upper(func.trim(Ysd499.del_flag)) == "X")
    elif estado_norm == "disponibles":
        query = query.filter(or_(
            Ysd499.del_flag.is_(None),
            func.trim(Ysd499.del_flag) == "",
            and_(func.upper(func.trim(Ysd499.del_flag)) != "X"),
        ))

    sort_cols = {
        "llave_sap": Ysd499.llave_sap,
        "sales_org": Ysd499.sales_org,
        "partner_func": Ysd499.partner_func,
        "customer": Ysd499.customer,
        "customer_desc": Ysd499.customer_desc,
        "material_raw": Ysd499.material_raw,
        "material_desc": Ysd499.material_desc,
        "sbu": Ysd499.sbu,
        "business_field": Ysd499.business_field,
        "pod_rel": Ysd499.pod_rel,
        "mns_of_trans": Ysd499.mns_of_trans,
        "def_sales_ptr": Ysd499.def_sales_ptr,
        "source_plant": Ysd499.source_plant,
        "personnel_no": Ysd499.personnel_no,
        "name_of_emp": Ysd499.name_of_emp,
        "rspo_flg": Ysd499.rspo_flg,
        "del_flag": Ysd499.del_flag,
        "created_at": Ysd499.created_at,
    }
    col = sort_cols.get(sort_by or "", Ysd499.customer_desc)
    direction = desc if sort_dir == "desc" else asc
    query = query.order_by(direction(col))

    total = query.count()
    paginas = max(1, (total + limit - 1) // limit)
    page = max(1, min(page, paginas))
    rows = query.offset((page - 1) * limit).limit(limit).all()

    return {
        "registros": [
            {
                "id": r.id,
                "llave_sap": r.llave_sap,
                "sales_org": r.sales_org,
                "partner_func": r.partner_func,
                "customer": r.customer,
                "customer_desc": r.customer_desc,
                "material_raw": r.material_raw,
                "material_desc": r.material_desc,
                "sbu": r.sbu,
                "business_field": r.business_field,
                "pod_rel": r.pod_rel,
                "mns_of_trans": r.mns_of_trans,
                "def_sales_ptr": r.def_sales_ptr,
                "source_plant": r.source_plant,
                "personnel_no": r.personnel_no,
                "name_of_emp": r.name_of_emp,
                "rspo_flg": r.rspo_flg,
                "del_flag": r.del_flag,
                "fecha_carga": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
        "total": total_all,
        "filtrados": total,
        "disponibles": disponibles,
        "eliminados": eliminados,
        "paginas": paginas,
        "pagina": page,
        "limit": limit,
    }


@router.post("/ysd499")
def cargar_ysd499(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.actualizador_precio, RolUsuario.administrador))
):
    contenido = file.file.read()
    try:
        try:
            df = _read_excel(contenido, file.filename, sheet_name="YSD499")
        except Exception:
            df = _read_excel(contenido, file.filename, sheet_name=0)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error leyendo archivo: {str(e)}")

    df.columns = [str(c).strip() for c in df.columns]
    df = df.loc[:, [
        c for c in df.columns
        if c and c.lower() != "nan" and not str(c).startswith("Unnamed")
    ]]

    if "Customer" not in df.columns and "Material" not in df.columns:
        raise HTTPException(
            status_code=400,
            detail=f"No se reconocieron columnas de YSD499. Encabezados: {list(df.columns)[:20]}",
        )

    nuevos = 0
    actualizados = 0
    omitidos = 0
    llaves_vistas = set()

    for _, row in df.iterrows():
        sales_org = _ysd499_cell(row, "Sales Org.", "Sales Org", "SalesOrg")
        partner_func = _ysd499_cell(row, "Partner Function", "Partner Func", "Partner Func.", "PartnerFunc")
        customer = _ysd499_cell(row, "Customer")
        material = _ysd499_cell(row, "Material")
        personnel_no = _ysd499_cell(row, "Personnel No.", "Personnel No", "PersonnelNo")

        if not customer and not material:
            omitidos += 1
            continue

        llave = "|".join([
            sales_org or "",
            partner_func or "",
            customer or "",
            material or "",
            personnel_no or "",
        ])
        if not llave.replace("|", "") or llave in llaves_vistas:
            omitidos += 1
            continue
        llaves_vistas.add(llave)

        fields = {
            "sales_org": sales_org,
            "partner_func": partner_func,
            "customer": customer,
            "customer_desc": _ysd499_cell(row, "Description"),
            "material_raw": material,
            "material_desc": _ysd499_cell(row, "Material description", "Material desc", "Material Desc"),
            "sbu": _ysd499_cell(row, "SBU"),
            "business_field": _ysd499_cell(row, "BF", "Business Field"),
            "pod_rel": _ysd499_cell(row, "POD-Rel", "POD Rel", "POD-Rel."),
            "mns_of_trans": _ysd499_cell(row, "Mns. of Transport", "Mns. of Trans", "Mns of Trans", "Means of Trans"),
            "def_sales_ptr": _ysd499_cell(row, "Def. Sales Ptn", "Def. Sales Ptr", "Def Sales Ptr", "Def. Sales Ptr."),
            "source_plant": _ysd499_cell(row, "Source Plant"),
            "personnel_no": personnel_no,
            "name_of_emp": _ysd499_cell(row, "Name of employee", "Name of emp", "Name of Emp"),
            "rspo_flg": _ysd499_cell(row, "RSPO FLG", "RSPO Flg"),
            "del_flag": _ysd499_cell(row, "Del.", "Del", "Delete"),
            "cargado_por": current_user.id,
        }

        try:
            existente = db.query(Ysd499).filter(Ysd499.llave_sap == llave).first()
            if existente:
                for k, v in fields.items():
                    setattr(existente, k, v)
                actualizados += 1
            else:
                db.add(Ysd499(llave_sap=llave, **fields))
                nuevos += 1
            db.flush()
        except Exception:
            db.rollback()
            omitidos += 1

    registrar_auditoria(db, current_user.id, "crear", "ysd499", None,
        f"Archivo YSD499 cargado: {nuevos} nuevos, {actualizados} actualizados, {omitidos} omitidos")
    db.commit()
    from app.services.vendedor_ysd import invalidate_alcance_cache
    invalidate_alcance_cache()
    return {
        "mensaje": "YSD499 procesado",
        "nuevos": nuevos,
        "actualizados": actualizados,
        "omitidos": omitidos,
    }


@router.post("/simulacion")
def cargar_simulacion(
    file: UploadFile = File(...),
    periodo: str = "Mar 2026",
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.actualizador_simulacion, RolUsuario.administrador))
):
    contenido = file.file.read()
    try:
        # Excel: fila de encabezado con "Material" en col 1 (col 0 = llave sin título)
        # Cols: llave | Material | Material description | Val Class | Val Class Descrip |
        #       Pro. Type | Pro. Type Descrip | Plant | Base Unit | Total Stock |
        #       Fixed/Variable/Full (Actual) | Fixed/Variable/Full (Expected) | Var %
        preview = _read_excel(contenido, file.filename, sheet_name=0, header=None)
        header_row = 0
        for i in range(min(25, len(preview))):
            for j in range(min(3, preview.shape[1])):
                val = str(preview.iloc[i, j]).strip().lower() if pd.notna(preview.iloc[i, j]) else ""
                if val == "material":
                    header_row = i
                    break
            else:
                continue
            break

        df = _read_excel(contenido, file.filename, sheet_name=0, header=header_row)
        # La llave está en col 0; si viene vacía en el header, dropna sobre material (col 1)
        if len(df.columns) > 1:
            df = df.dropna(subset=[df.columns[1]])
        else:
            df = df.dropna(subset=[df.columns[0]])
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error leyendo archivo: {str(e)}")

    def sf(val):
        try:
            return float(val) if pd.notna(val) else 0.0
        except Exception:
            return 0.0

    def sc(val):
        if pd.isna(val):
            return ""
        if isinstance(val, float) and val == int(val):
            return str(int(val))
        if isinstance(val, int):
            return str(val)
        s = str(val).strip()
        if s.endswith(".0") and s[:-2].replace("-", "").isdigit():
            return s[:-2]
        return "" if s == "nan" else s

    nuevos = 0
    actualizados = 0
    omitidos = 0

    for _, row in df.iterrows():
        if len(row) < 10:
            omitidos += 1
            continue

        # Col 0 = llave precalculada; Col 1 = código material
        material_code = sc(row.iloc[1])
        if not material_code:
            omitidos += 1
            continue

        try:
            float(material_code[0])
        except (ValueError, IndexError):
            omitidos += 1
            continue

        planta_code = sc(row.iloc[7]) if len(row) > 7 else ""
        llave = sc(row.iloc[0]) or f"{material_code}{planta_code}"
        if not llave:
            omitidos += 1
            continue

        campos = dict(
            material_raw=material_code or None,
            material_descripcion=sc(row.iloc[2]) or None,
            val_class=sc(row.iloc[3]) or None,
            val_class_descrip=sc(row.iloc[4]) or None,
            pro_type=sc(row.iloc[5]) or None,
            pro_type_descrip=sc(row.iloc[6]) or None,
            planta_raw=planta_code or None,
            base_unit=sc(row.iloc[8]) if len(row) > 8 else None,
            total_stock=sf(row.iloc[9]) if len(row) > 9 else 0.0,
            fixed_cost_actual=sf(row.iloc[10]) if len(row) > 10 else 0.0,
            variable_cost_actual=sf(row.iloc[11]) if len(row) > 11 else 0.0,
            full_cost_actual=sf(row.iloc[12]) if len(row) > 12 else 0.0,
            fixed_cost_esperado=sf(row.iloc[13]) if len(row) > 13 else 0.0,
            costo_variable_esperado=sf(row.iloc[14]) if len(row) > 14 else 0.0,
            costo_total_esperado=sf(row.iloc[15]) if len(row) > 15 else 0.0,
            var_variable=sf(row.iloc[16]) if len(row) > 16 else 0.0,
            cargado_por=current_user.id,
        )

        existente = db.query(Simulacion).filter(
            Simulacion.llave_sap == llave,
            Simulacion.periodo == periodo
        ).first()

        try:
            if existente:
                for k, v in campos.items():
                    setattr(existente, k, v)
                db.flush()
                actualizados += 1
            else:
                db.add(Simulacion(llave_sap=llave, periodo=periodo, **campos))
                db.flush()
                nuevos += 1
        except Exception:
            db.rollback()
            omitidos += 1

    registrar_auditoria(db, current_user.id, "crear", "simulacion", None,
        f"Archivo Simulación cargado para {periodo}: {nuevos} nuevos, {actualizados} actualizados, {omitidos} omitidos")
    db.commit()
    return {
        "mensaje": "Simulación procesada",
        "periodo": periodo,
        "nuevos": nuevos,
        "actualizados": actualizados,
        "omitidos": omitidos,
    }


@router.get("/simulacion-info")
def simulacion_info(
    material_codigo: str,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    registro = (
        db.query(Simulacion)
        .filter(Simulacion.material_raw == material_codigo)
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