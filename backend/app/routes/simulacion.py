from typing import Optional
from datetime import datetime
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func, asc, desc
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


@router.get("/")
def listar_simulacion(
    periodo:          Optional[str]   = None,
    planta:           Optional[str]   = None,
    tendencia:        Optional[str]   = None,   # sube | baja | igual | sin_datos
    material_codigo:  Optional[str]   = None,
    material_nombre:  Optional[str]   = None,
    costo_min:        Optional[float] = None,
    costo_max:        Optional[float] = None,
    sort_by:          Optional[str]   = None,   # material_raw | planta_raw | total_stock | costo_variable_esperado | costo_total_esperado
    sort_dir:         Optional[str]   = "asc",  # asc | desc
    page:      int             = 1,
    limit:     int             = PAGE_SIZE,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    # ── Periodos disponibles ───────────────────────────────────────────────
    periodos = sorted(
        [r[0] for r in db.query(Simulacion.periodo).distinct().all() if r[0]]
    )
    if not periodos:
        return {"periodos": [], "periodo_activo": None, "anterior_periodo": None,
                "registros": [], "total": 0, "paginas": 0, "pagina": 1}

    periodo_activo = periodo if periodo in periodos else periodos[-1]

    # Periodo inmediatamente anterior (no todos los anteriores)
    idx = periodos.index(periodo_activo)
    periodo_anterior = periodos[idx - 1] if idx > 0 else None

    # ── Cargar comparativas solo del periodo anterior ──────────────────────
    # (mapa llave_sap → registro anterior, cargado UNA sola vez)
    previos_map: dict = {}
    if periodo_anterior:
        previos = (
            db.query(Simulacion)
            .filter(Simulacion.periodo == periodo_anterior)
            .all()
        )
        previos_map = {r.llave_sap: r for r in previos}

    # ── Función que resuelve tendencia de un registro ──────────────────────
    def resolver_tendencia(r: Simulacion):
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

    # ── Query base del periodo activo ──────────────────────────────────────
    q = (
        db.query(Simulacion)
        .filter(Simulacion.periodo == periodo_activo)
    )

    if planta:
        q = q.filter(Simulacion.planta_raw == planta)
    if material_codigo:
        q = q.filter(Simulacion.material_raw.ilike(f"%{material_codigo}%"))
    if material_nombre:
        q = q.filter(Simulacion.material_descripcion.ilike(f"%{material_nombre}%"))
    if costo_min is not None:
        q = q.filter(Simulacion.costo_variable_esperado >= costo_min)
    if costo_max is not None:
        q = q.filter(Simulacion.costo_variable_esperado <= costo_max)

    # El filtro de tendencia requiere resolver en Python; lo aplicamos post-query
    # Para los demás filtros usamos DB-level para eficiencia

    # ── Orden ─────────────────────────────────────────────────────────────────
    _sort_cols = {
        "material_raw":             Simulacion.material_raw,
        "material_descripcion":     Simulacion.material_descripcion,
        "planta_raw":               Simulacion.planta_raw,
        "total_stock":              Simulacion.total_stock,
        "costo_variable_esperado":  Simulacion.costo_variable_esperado,
        "costo_total_esperado":     Simulacion.costo_total_esperado,
    }
    _col = _sort_cols.get(sort_by, Simulacion.material_descripcion)
    _dir = desc if sort_dir == "desc" else asc
    q = q.order_by(_dir(_col))

    # ── Paginación ─────────────────────────────────────────────────────────
    if tendencia:
        # Necesitamos filtrar por tendencia en Python → cargamos todo el periodo filtrado
        # (el resto de filtros ya redujo el set en la DB)
        todos = q.all()

        filtered = []
        for r in todos:
            variacion, tend, anterior = resolver_tendencia(r)
            tend_real = tend if tend else ("sin_datos" if anterior is None else "igual")
            if tendencia == "sin_datos" and anterior is None:
                filtered.append((r, variacion, tend, anterior))
            elif tendencia != "sin_datos" and tend == tendencia:
                filtered.append((r, variacion, tend, anterior))

        # Python-level sort (tendencia already filtered in memory)
        _py_sort_map = {
            "material_raw":            lambda x: (x[0].material_raw or ""),
            "material_descripcion":    lambda x: (x[0].material_descripcion or ""),
            "planta_raw":              lambda x: (x[0].planta_raw or ""),
            "total_stock":             lambda x: (float(x[0].total_stock) if x[0].total_stock else 0),
            "costo_variable_esperado": lambda x: (float(x[0].costo_variable_esperado) if x[0].costo_variable_esperado else 0),
            "costo_total_esperado":    lambda x: (float(x[0].costo_total_esperado) if x[0].costo_total_esperado else 0),
            "variacion_pct":           lambda x: (x[1] or 0),
        }
        _py_key = _py_sort_map.get(sort_by, _py_sort_map["material_descripcion"])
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

        result = []
        for r in registros:
            variacion, tend, anterior = resolver_tendencia(r)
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


def _build_row(r: Simulacion, variacion_pct, tendencia, anterior) -> dict:
    return {
        "id":                      r.id,
        "llave_sap":               r.llave_sap,
        "material_raw":            r.material_raw,
        "material_descripcion":    r.material_descripcion,
        "planta_raw":              r.planta_raw,
        "periodo":                 r.periodo,
        "total_stock":             float(r.total_stock) if r.total_stock else None,
        "costo_variable_esperado": float(r.costo_variable_esperado) if r.costo_variable_esperado else None,
        "costo_total_esperado":    float(r.costo_total_esperado) if r.costo_total_esperado else None,
        "fecha_carga":             r.created_at.isoformat() if r.created_at else None,
        "anterior_periodo":        anterior.periodo if anterior else None,
        "anterior_costo_variable": float(anterior.costo_variable_esperado) if anterior and anterior.costo_variable_esperado else None,
        "variacion_pct":           variacion_pct,
        "tendencia":               tendencia,
    }
