from typing import Optional
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import asc, desc, or_
from database import get_db
from app.models.models import Simulacion, Usuario
from app.services.deps import get_current_user

router = APIRouter(prefix="/api/simulacion", tags=["simulacion"])

PAGE_SIZE = 50


@router.get("/periodos")
def listar_periodos(
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    rows = db.query(Simulacion.periodo).distinct().all()
    return [r[0] for r in rows if r[0]]


@router.get("/plantas")
def listar_plantas(
    periodo: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    q = db.query(Simulacion.planta_raw).distinct()
    if periodo:
        q = q.filter(Simulacion.periodo == periodo)
    return sorted([r[0] for r in q.all() if r[0]])


_MESES_ORD = {
    "Ene": 1, "Feb": 2, "Mar": 3, "Abr": 4, "May": 5, "Jun": 6,
    "Jul": 7, "Ago": 8, "Sep": 9, "Oct": 10, "Nov": 11, "Dic": 12,
}


def _periodo_sort_key(periodo: str) -> tuple:
    parts = (periodo or "").split()
    mes = _MESES_ORD.get(parts[0], 0) if parts else 0
    anio = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else 0
    return (anio, mes)


def _periodo_actual_label() -> str:
    from datetime import datetime
    meses = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
    now = datetime.now()
    return f"{meses[now.month - 1]} {now.year}"


def _resolver_periodo_activo(periodos: list[str], periodo: Optional[str]) -> str:
    if periodo and periodo in periodos:
        return periodo
    actual = _periodo_actual_label()
    if actual in periodos:
        return actual
    return periodos[-1]


@router.get("/tendencias")
def tendencias_costo(
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    rows = (
        db.query(
            Simulacion.material_raw,
            Simulacion.material_descripcion,
            Simulacion.planta_raw,
            Simulacion.periodo,
            Simulacion.costo_variable_esperado,
            Simulacion.costo_total_esperado,
            Simulacion.llave_sap,
        )
        .filter(
            Simulacion.periodo.isnot(None),
            Simulacion.material_raw.isnot(None),
        )
        .all()
    )

    periodos_set = set()
    # material -> { desc, plantas: { planta -> {periodo: costs} } }
    materials: dict = {}

    for mat, desc, planta, periodo, costo_var, costo_tot, llave in rows:
        if not mat or not periodo:
            continue
        periodos_set.add(periodo)
        planta_key = planta or "—"
        entry = materials.setdefault(mat, {
            "material_raw": mat,
            "material_descripcion": desc or mat,
            "plantas": {},
        })
        if desc and not entry["material_descripcion"]:
            entry["material_descripcion"] = desc
        planta_entry = entry["plantas"].setdefault(planta_key, {})
        planta_entry[periodo] = {
            "periodo": periodo,
            "costo_variable": float(costo_var) if costo_var is not None else None,
            "costo_total": float(costo_tot) if costo_tot is not None else None,
            "llave_sap": llave,
        }

    periodos = sorted(periodos_set, key=_periodo_sort_key)

    materiales_out = []
    for mat, data in materials.items():
        plantas_out = []
        for planta, by_periodo in data["plantas"].items():
            puntos = [
                by_periodo[p]
                for p in periodos
                if p in by_periodo and (
                    by_periodo[p]["costo_variable"] is not None
                    or by_periodo[p]["costo_total"] is not None
                )
            ]
            if not puntos:
                continue
            plantas_out.append({"planta_raw": planta, "puntos": puntos})
        if not plantas_out:
            continue
        # prefer materials with history across periods
        max_pts = max(len(p["puntos"]) for p in plantas_out)
        materiales_out.append({
            "material_raw": data["material_raw"],
            "material_descripcion": data["material_descripcion"],
            "plantas": plantas_out,
            "_rank": max_pts,
        })

    materiales_out.sort(key=lambda m: (-m["_rank"], m["material_descripcion"] or m["material_raw"]))
    for m in materiales_out:
        del m["_rank"]

    return {"periodos": periodos, "materiales": materiales_out}


@router.get("/stats")
def stats_simulacion(
    periodo: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    periodos = sorted(
        [r[0] for r in db.query(Simulacion.periodo).distinct().all() if r[0]],
        key=_periodo_sort_key,
    )
    if not periodos:
        return {"suben": 0, "bajan": 0, "iguales": 0, "sin_datos": 0, "total": 0}

    periodo_activo = _resolver_periodo_activo(periodos, periodo)
    idx = periodos.index(periodo_activo)
    periodo_anterior = periodos[idx - 1] if idx > 0 else None

    previos_map: dict = {}
    if periodo_anterior:
        previos = (
            db.query(Simulacion.llave_sap, Simulacion.costo_variable_esperado)
            .filter(Simulacion.periodo == periodo_anterior)
            .all()
        )
        previos_map = {llave: costo for llave, costo in previos}

    actual = (
        db.query(Simulacion.llave_sap, Simulacion.costo_variable_esperado)
        .filter(Simulacion.periodo == periodo_activo)
        .all()
    )

    suben = bajan = iguales = sin_datos = 0
    for llave, curr in actual:
        prev = previos_map.get(llave)
        if prev is None or curr is None:
            sin_datos += 1
            continue
        prev_val = float(prev)
        curr_val = float(curr)
        if prev_val == 0:
            sin_datos += 1
            continue
        variacion = (curr_val - prev_val) / prev_val * 100
        if variacion > 0.05:
            suben += 1
        elif variacion < -0.05:
            bajan += 1
        else:
            iguales += 1

    return {
        "suben": suben,
        "bajan": bajan,
        "iguales": iguales,
        "sin_datos": sin_datos,
        "total": len(actual),
    }


@router.get("/")
def listar_simulacion(
    periodo:          Optional[str]   = None,
    planta:           Optional[str]   = None,
    tendencia:        Optional[str]   = None,
    material_codigo:  Optional[str]   = None,
    material_nombre:  Optional[str]   = None,
    costo_min:        Optional[float] = None,
    costo_max:        Optional[float] = None,
    busqueda:         Optional[str]   = None,
    sort_by:          Optional[str]   = None,
    sort_dir:         Optional[str]   = "asc",
    page:      int             = 1,
    limit:     int             = PAGE_SIZE,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    periodos = sorted(
        [r[0] for r in db.query(Simulacion.periodo).distinct().all() if r[0]],
        key=_periodo_sort_key,
    )
    if not periodos:
        return {"periodos": [], "periodo_activo": None, "anterior_periodo": None,
                "registros": [], "total": 0, "paginas": 0, "pagina": 1}

    periodo_activo = _resolver_periodo_activo(periodos, periodo)

    idx = periodos.index(periodo_activo)
    periodo_anterior = periodos[idx - 1] if idx > 0 else None

    def resolver_tendencia(r: Simulacion, previos_map: dict):
        anterior = previos_map.get(r.llave_sap)
        if not anterior or not anterior.costo_variable_esperado or not r.costo_variable_esperado:
            return None, None, None
        prev_val = float(anterior.costo_variable_esperado)
        curr_val = float(r.costo_variable_esperado)
        if prev_val == 0:
            return None, None, anterior
        variacion = round((curr_val - prev_val) / prev_val * 100, 2)
        if variacion > 0.05:
            tend = "sube"
        elif variacion < -0.05:
            tend = "baja"
        else:
            tend = "igual"
        return variacion, tend, anterior

    def cargar_previos(llaves: list) -> dict:
        if not periodo_anterior or not llaves:
            return {}
        previos = (
            db.query(Simulacion)
            .filter(
                Simulacion.periodo == periodo_anterior,
                Simulacion.llave_sap.in_(llaves),
            )
            .all()
        )
        return {r.llave_sap: r for r in previos}

    q = (
        db.query(Simulacion)
        .filter(Simulacion.periodo == periodo_activo)
    )

    if planta:
        q = q.filter(Simulacion.planta_raw == planta)
    if busqueda and busqueda.strip():
        term = f"%{busqueda.strip()}%"
        q = q.filter(or_(
            Simulacion.material_raw.ilike(term),
            Simulacion.material_descripcion.ilike(term),
            Simulacion.planta_raw.ilike(term),
            Simulacion.llave_sap.ilike(term),
            Simulacion.val_class.ilike(term),
            Simulacion.val_class_descrip.ilike(term),
            Simulacion.pro_type.ilike(term),
            Simulacion.pro_type_descrip.ilike(term),
        ))
    elif material_codigo:
        q = q.filter(Simulacion.material_raw.ilike(f"%{material_codigo}%"))
    if material_nombre:
        q = q.filter(Simulacion.material_descripcion.ilike(f"%{material_nombre}%"))
    if costo_min is not None:
        q = q.filter(Simulacion.costo_variable_esperado >= costo_min)
    if costo_max is not None:
        q = q.filter(Simulacion.costo_variable_esperado <= costo_max)

    _sort_cols = {
        "material_raw":             Simulacion.material_raw,
        "material_descripcion":     Simulacion.material_descripcion,
        "val_class":                Simulacion.val_class,
        "val_class_descrip":        Simulacion.val_class_descrip,
        "pro_type":                 Simulacion.pro_type,
        "pro_type_descrip":         Simulacion.pro_type_descrip,
        "planta_raw":               Simulacion.planta_raw,
        "base_unit":                Simulacion.base_unit,
        "total_stock":              Simulacion.total_stock,
        "fixed_cost_actual":        Simulacion.fixed_cost_actual,
        "variable_cost_actual":     Simulacion.variable_cost_actual,
        "full_cost_actual":         Simulacion.full_cost_actual,
        "fixed_cost_esperado":      Simulacion.fixed_cost_esperado,
        "costo_variable_esperado":  Simulacion.costo_variable_esperado,
        "costo_total_esperado":     Simulacion.costo_total_esperado,
        "var_variable":             Simulacion.var_variable,
    }
    if sort_by and sort_by in _sort_cols:
        _dir = desc if sort_dir == "desc" else asc
        q = q.order_by(_dir(_sort_cols[sort_by]))
    else:
        q = q.order_by(asc(Simulacion.id))

    def _num(x):
        return float(x) if x is not None else 0

    if tendencia:
        previos_map = {}
        if periodo_anterior:
            previos = (
                db.query(Simulacion)
                .filter(Simulacion.periodo == periodo_anterior)
                .all()
            )
            previos_map = {r.llave_sap: r for r in previos}

        todos = q.all()

        filtered = []
        for r in todos:
            variacion, tend, anterior = resolver_tendencia(r, previos_map)
            if tendencia == "sin_datos" and anterior is None:
                filtered.append((r, variacion, tend, anterior))
            elif tendencia != "sin_datos" and tend == tendencia:
                filtered.append((r, variacion, tend, anterior))

        _py_sort_map = {
            "material_raw":            lambda x: (x[0].material_raw or ""),
            "material_descripcion":    lambda x: (x[0].material_descripcion or ""),
            "val_class":               lambda x: (x[0].val_class or ""),
            "val_class_descrip":       lambda x: (x[0].val_class_descrip or ""),
            "pro_type":                lambda x: (x[0].pro_type or ""),
            "pro_type_descrip":        lambda x: (x[0].pro_type_descrip or ""),
            "planta_raw":              lambda x: (x[0].planta_raw or ""),
            "base_unit":               lambda x: (x[0].base_unit or ""),
            "total_stock":             lambda x: _num(x[0].total_stock),
            "fixed_cost_actual":       lambda x: _num(x[0].fixed_cost_actual),
            "variable_cost_actual":    lambda x: _num(x[0].variable_cost_actual),
            "full_cost_actual":        lambda x: _num(x[0].full_cost_actual),
            "fixed_cost_esperado":     lambda x: _num(x[0].fixed_cost_esperado),
            "costo_variable_esperado": lambda x: _num(x[0].costo_variable_esperado),
            "costo_total_esperado":    lambda x: _num(x[0].costo_total_esperado),
            "var_variable":            lambda x: _num(x[0].var_variable),
            "variacion_pct":           lambda x: (x[1] or 0),
        }
        _py_key = _py_sort_map.get(sort_by) if sort_by else None
        if _py_key is None:
            _py_key = lambda x: x[0].id or 0
        filtered.sort(key=_py_key, reverse=(sort_dir == "desc"))

        total   = len(filtered)
        paginas = max(1, (total + limit - 1) // limit)
        page    = max(1, min(page, paginas))
        pagina  = filtered[(page - 1) * limit : page * limit]

        result = []
        for r, variacion, tend, anterior in pagina:
            result.append(_build_row(r, variacion, tend, anterior))

    else:
        total   = q.count()
        paginas = max(1, (total + limit - 1) // limit)
        page    = max(1, min(page, paginas))
        registros = q.offset((page - 1) * limit).limit(limit).all()

        previos_map = cargar_previos([r.llave_sap for r in registros])
        result = []
        for r in registros:
            variacion, tend, anterior = resolver_tendencia(r, previos_map)
            result.append(_build_row(r, variacion, tend, anterior))

    return {
        "periodos":        periodos,
        "periodo_activo":  periodo_activo,
        "anterior_periodo": periodo_anterior,
        "registros":       result,
        "total":           total,
        "paginas":         paginas,
        "pagina":          page,
        "limit":           limit,
    }


def _f(v):
    return float(v) if v is not None else None


def _build_row(r: Simulacion, variacion_pct, tendencia, anterior) -> dict:
    return {
        "id":                      r.id,
        "llave_sap":               r.llave_sap,
        "material_raw":            r.material_raw,
        "material_descripcion":    r.material_descripcion,
        "val_class":               r.val_class,
        "val_class_descrip":       r.val_class_descrip,
        "pro_type":                r.pro_type,
        "pro_type_descrip":        r.pro_type_descrip,
        "planta_raw":              r.planta_raw,
        "base_unit":               r.base_unit,
        "periodo":                 r.periodo,
        "total_stock":             _f(r.total_stock),
        "fixed_cost_actual":       _f(r.fixed_cost_actual),
        "variable_cost_actual":    _f(r.variable_cost_actual),
        "full_cost_actual":        _f(r.full_cost_actual),
        "fixed_cost_esperado":     _f(r.fixed_cost_esperado),
        "costo_variable_esperado": _f(r.costo_variable_esperado),
        "costo_total_esperado":    _f(r.costo_total_esperado),
        "var_variable":            _f(r.var_variable),
        "fecha_carga":             r.created_at.isoformat() if r.created_at else None,
        "anterior_periodo":        anterior.periodo if anterior else None,
        "anterior_costo_variable": _f(anterior.costo_variable_esperado) if anterior else None,
        "variacion_pct":           variacion_pct,
        "tendencia":               tendencia,
    }
