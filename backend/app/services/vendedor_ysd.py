from typing import Optional, List, Dict, Any, Tuple
import time

from sqlalchemy import and_, or_, func, asc, desc, text
from sqlalchemy.orm import Session

from app.models.models import Usuario, Ysd549, Ysd499

_DELETED_FLAGS = ("X", "Y", "1", "TRUE", "SI", "SÍ", "YES", "x", "y")

_alcance_cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}
_ALCANCE_TTL_SEC = 120.0
_cruce_asig_cache: Dict[str, Any] = {"t": 0.0, "items": None}
_CRUCE_ASIG_TTL_SEC = 120.0
_detalle_cache: Dict[str, Any] = {"t": 0.0, "key": None, "rows": None}
_DETALLE_TTL_SEC = 45.0


def _norm(val: Optional[str]) -> str:
    return (val or "").strip()


def _code_key(val: Optional[str]) -> str:
    """Clave estable para códigos SAP (quita ceros a la izquierda si es numérico)."""
    s = _norm(val)
    if not s:
        return ""
    if s.isdigit():
        return s.lstrip("0") or "0"
    return s.upper()


def _codes_match(a: Optional[str], b: Optional[str]) -> bool:
    ka, kb = _code_key(a), _code_key(b)
    return bool(ka and kb and ka == kb)


def par_en_alcance_vendedor(pares: List[Tuple[str, str]], ship: str, mat: str) -> bool:
    ship_n, mat_n = _norm(ship), _norm(mat)
    if not ship_n or not mat_n:
        return False
    for s, m in pares:
        if _codes_match(s, ship_n) and _codes_match(m, mat_n):
            return True
    return False


def vendedor_puede_par_cruce(db: Session, user, ship: str, mat: str) -> bool:
    from app.models.models import RolUsuario
    if user.rol == RolUsuario.administrador:
        return True
    if user.rol != RolUsuario.vendedor:
        return False
    alcance = alcance_vendedor_ysd(db, user.codigo_empleado)
    if par_en_alcance_vendedor(alcance.get("pares") or [], ship, mat):
        return True
    cruce = resolver_vendedor_ysd(db, ship, mat)
    if cruce and cruce.get("match") and _codes_match(cruce.get("personnel_no"), user.codigo_empleado):
        return True
    return False


def _is_deleted(del_flag: Optional[str]) -> bool:
    flag = _norm(del_flag).upper()
    if not flag:
        return False
    return flag in {f.upper() for f in _DELETED_FLAGS}


def _del_flag_activo():
    """Solo filas YSD499 no marcadas como eliminadas. Evita TRIM/UPPER para usar índices."""
    deleted = ("X", "Y", "1", "TRUE", "SI", "SÍ", "YES", "x", "y", "true", "si", "sí", "yes")
    return or_(
        Ysd499.del_flag.is_(None),
        Ysd499.del_flag == "",
        ~Ysd499.del_flag.in_(deleted),
    )


def invalidate_alcance_cache(personnel_no: Optional[str] = None) -> None:
    _cruce_asig_cache["t"] = 0.0
    _cruce_asig_cache["items"] = None
    _detalle_cache["t"] = 0.0
    _detalle_cache["key"] = None
    _detalle_cache["rows"] = None
    if personnel_no is None:
        _alcance_cache.clear()
        return
    _alcance_cache.pop(_code_key(personnel_no), None)


def get_detalle_cache(key: str) -> Optional[List[Dict[str, Any]]]:
    now = time.monotonic()
    if (
        _detalle_cache.get("rows") is not None
        and _detalle_cache.get("key") == key
        and now - float(_detalle_cache.get("t") or 0) < _DETALLE_TTL_SEC
    ):
        return _detalle_cache["rows"]
    return None


def set_detalle_cache(key: str, rows: List[Dict[str, Any]]) -> None:
    _detalle_cache["t"] = time.monotonic()
    _detalle_cache["key"] = key
    _detalle_cache["rows"] = rows


def _personnel_candidates(personnel: str) -> List[str]:
    p = _norm(personnel)
    if not p:
        return []
    keys = {p, _code_key(p)}
    k = _code_key(p)
    if k.isdigit():
        keys.add(k)
        keys.add(k.zfill(8))
        keys.add(k.zfill(10))
    return [x for x in keys if x]


def resolver_vendedor_ysd(
    db: Session,
    ship_to: str,
    material: str,
) -> Optional[dict]:
    """
    Si en YSD549 existe Ship-to + Material y en YSD499 existe
    Customer + Material con los mismos valores, se obtiene el vendedor
    (Personnel No. / Name of employee → usuario.codigo_empleado).
    """
    ship = _norm(ship_to)
    mat = _norm(material)
    if not ship or not mat:
        return None

    y549 = (
        db.query(Ysd549)
        .filter(
            Ysd549.ship_to_raw == ship,
            Ysd549.material_raw == mat,
        )
        .first()
    )
    if not y549:
        y549 = (
            db.query(Ysd549)
            .filter(Ysd549.llave_sap == f"{ship}{mat}")
            .first()
        )
    if not y549:
        return {
            "match": False,
            "motivo": "Sin coincidencia en YSD549 (Ship To + Material)",
            "ship_to": ship,
            "material": mat,
        }

    candidatos = (
        db.query(Ysd499)
        .filter(
            Ysd499.customer == ship,
            Ysd499.material_raw == mat,
        )
        .all()
    )
    if not candidatos:
        return {
            "match": False,
            "motivo": "Hay YSD549, pero no hay Customer + Material en YSD499",
            "ship_to": ship,
            "material": mat,
        }

    row = next((r for r in candidatos if not _is_deleted(r.del_flag)), None)
    if row is None:
        return {
            "match": False,
            "motivo": "La coincidencia en YSD499 está marcada como eliminada",
            "ship_to": ship,
            "material": mat,
        }

    personnel = _norm(row.personnel_no)[:20]
    nombre_emp = _norm(row.name_of_emp) or None
    if not personnel:
        return {
            "match": False,
            "motivo": "YSD499 coincide pero no tiene Personnel No.",
            "ship_to": ship,
            "material": mat,
            "name_of_emp": nombre_emp,
        }

    usuario = (
        db.query(Usuario)
        .filter(
            Usuario.codigo_empleado == personnel,
            Usuario.activo == True,
        )
        .first()
    )

    return {
        "match": True,
        "ship_to": ship,
        "material": mat,
        "personnel_no": personnel,
        "name_of_emp": nombre_emp,
        "vendedor_id": usuario.id if usuario else None,
        "vendedor_nombre": usuario.nombre if usuario else nombre_emp,
        "vendedor_email": usuario.email if usuario else None,
        "usuario_encontrado": usuario is not None,
    }


def alcance_vendedor_ysd(db: Session, personnel_no: Optional[str]) -> Dict[str, Any]:
    """
    Ship To + Material asignados al vendedor vía cruce YSD549 ↔ YSD499.
    Parte desde YSD499 filtrado por Personnel No. (set pequeño) y luego hace join.
    """
    personnel = _norm(personnel_no)
    empty: Dict[str, Any] = {"ship_tos": set(), "materiales": set(), "pares": []}
    if not personnel:
        return empty

    personnel_key = _code_key(personnel)
    now = time.monotonic()
    cached = _alcance_cache.get(personnel_key)
    if cached and now - cached[0] < _ALCANCE_TTL_SEC:
        return cached[1]

    candidates = _personnel_candidates(personnel)
    rows = (
        db.query(
            Ysd549.ship_to_raw.label("ship"),
            Ysd549.material_raw.label("mat"),
        )
        .join(
            Ysd499,
            and_(
                Ysd549.ship_to_raw == Ysd499.customer,
                Ysd549.material_raw == Ysd499.material_raw,
            ),
        )
        .filter(
            Ysd499.personnel_no.in_(candidates),
            _del_flag_activo(),
            Ysd549.ship_to_raw.isnot(None),
            Ysd549.ship_to_raw != "",
            Ysd549.material_raw.isnot(None),
            Ysd549.material_raw != "",
        )
        .distinct()
        .all()
    )

    ship_tos = {r.ship for r in rows if r.ship}
    materiales = {r.mat for r in rows if r.mat}
    pares = [(r.ship, r.mat) for r in rows if r.ship and r.mat]
    result = {"ship_tos": ship_tos, "materiales": materiales, "pares": pares}
    _alcance_cache[personnel_key] = (now, result)
    return result


def cargar_cruce_por_pares(
    db: Session,
    pares: List[Tuple[str, str]],
) -> Dict[Tuple[str, str], Dict[str, Any]]:
    """
    Para una lista de (ship_to, material) carga datos del cruce YSD549 ↔ YSD499.
    Una sola consulta batch (no N+1).
    """
    out: Dict[Tuple[str, str], Dict[str, Any]] = {}
    uniq = {(_norm(s), _norm(m)) for s, m in pares if _norm(s) and _norm(m)}
    if not uniq:
        return out

    ships = list({s for s, _ in uniq})
    mats = list({m for _, m in uniq})

    rows = (
        db.query(Ysd549, Ysd499, Usuario)
        .join(
            Ysd499,
            and_(
                Ysd549.ship_to_raw == Ysd499.customer,
                Ysd549.material_raw == Ysd499.material_raw,
            ),
        )
        .outerjoin(
            Usuario,
            and_(
                Usuario.codigo_empleado == Ysd499.personnel_no,
                Usuario.activo == True,
            ),
        )
        .filter(
            Ysd549.ship_to_raw.in_(ships),
            Ysd549.material_raw.in_(mats),
            Ysd499.personnel_no.isnot(None),
            Ysd499.personnel_no != "",
            _del_flag_activo(),
        )
        .all()
    )

    for y549, y499, usuario in rows:
        key = (_norm(y549.ship_to_raw), _norm(y549.material_raw))
        if key not in uniq or key in out:
            continue
        out[key] = {
            "ship_to": key[0],
            "material": key[1],
            "precio_ref": str(y549.zc56) if y549.zc56 is not None else None,
            "moneda": y549.moneda,
            "canal_distribucion": y549.canal_distribucion,
            "business_field": y499.business_field,
            "sbu": y499.sbu,
            "personnel_no": _norm(y499.personnel_no),
            "name_of_emp": y499.name_of_emp,
            "vendedor_id": usuario.id if usuario else None,
            "vendedor_nombre": usuario.nombre if usuario else y499.name_of_emp,
            "usuario_encontrado": usuario is not None,
        }
    return out


def listar_cruce_asignaciones_ysd(db: Session) -> List[Dict[str, Any]]:
    """
    Todas las asignaciones del cruce YSD549 ↔ YSD499.
    Una fila por (Ship To + Material + Personnel No.).
    """
    now = time.monotonic()
    cached_items = _cruce_asig_cache.get("items")
    cached_t = float(_cruce_asig_cache.get("t") or 0)
    if cached_items is not None and now - cached_t < _CRUCE_ASIG_TTL_SEC:
        return cached_items

    rows = (
        db.query(
            Ysd549.id.label("y549_id"),
            Ysd549.ship_to_raw,
            Ysd549.ship_to_nombre,
            Ysd549.sold_to_raw,
            Ysd549.sold_to_nombre,
            Ysd549.material_raw,
            Ysd549.material_texto,
            Ysd549.zc56,
            Ysd549.moneda,
            Ysd549.canal_distribucion,
            Ysd499.id.label("y499_id"),
            Ysd499.customer,
            Ysd499.customer_desc,
            Ysd499.material_desc,
            Ysd499.business_field,
            Ysd499.sbu,
            Ysd499.source_plant,
            Ysd499.partner_func,
            Ysd499.personnel_no,
            Ysd499.name_of_emp,
            Usuario.id.label("usuario_id"),
            Usuario.nombre.label("usuario_nombre"),
            Usuario.email.label("usuario_email"),
        )
        .join(
            Ysd499,
            and_(
                Ysd549.ship_to_raw == Ysd499.customer,
                Ysd549.material_raw == Ysd499.material_raw,
            ),
        )
        .outerjoin(
            Usuario,
            and_(
                Usuario.codigo_empleado == Ysd499.personnel_no,
                Usuario.activo == True,
            ),
        )
        .filter(
            Ysd549.ship_to_raw.isnot(None),
            Ysd549.ship_to_raw != "",
            Ysd549.material_raw.isnot(None),
            Ysd549.material_raw != "",
            Ysd499.personnel_no.isnot(None),
            Ysd499.personnel_no != "",
            _del_flag_activo(),
        )
        .all()
    )

    seen = set()
    items: List[Dict[str, Any]] = []
    for r in rows:
        personnel = _norm(r.personnel_no)
        key = (_norm(r.ship_to_raw), _norm(r.material_raw), personnel)
        if not key[0] or not key[1] or key in seen:
            continue
        seen.add(key)
        items.append({
            "id": r.y549_id,
            "ysd549_id": r.y549_id,
            "ysd499_id": r.y499_id,
            "ship_to": r.ship_to_raw,
            "ship_to_nombre": r.ship_to_nombre,
            "sold_to": r.sold_to_raw,
            "sold_to_nombre": r.sold_to_nombre,
            "material": r.material_raw,
            "material_nombre": r.material_texto or r.material_desc,
            "precio_ref": str(r.zc56) if r.zc56 is not None else None,
            "moneda": r.moneda,
            "canal_distribucion": r.canal_distribucion,
            "customer": r.customer,
            "customer_desc": r.customer_desc,
            "business_field": r.business_field,
            "sbu": r.sbu,
            "source_plant": r.source_plant,
            "partner_func": r.partner_func,
            "personnel_no": personnel,
            "name_of_emp": r.name_of_emp,
            "vendedor_id": r.usuario_id,
            "vendedor_nombre": r.usuario_nombre if r.usuario_id else r.name_of_emp,
            "vendedor_email": r.usuario_email,
            "usuario_encontrado": r.usuario_id is not None,
        })

    _cruce_asig_cache["t"] = now
    _cruce_asig_cache["items"] = items
    return items


def listar_cruce_vendedor_ysd(
    db: Session,
    q: Optional[str] = None,
    page: int = 1,
    limit: int = 50,
    sort_by: Optional[str] = None,
    sort_dir: str = "asc",
    solo_con_usuario: bool = False,
    personnel_no: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Filas donde YSD549.Ship To + Material = YSD499.Customer + Material
    y hay vendedor (Personnel No.) en YSD499.

    Optimización: igualdad directa (sin TRIM en el JOIN) + filtro de
    personnel_no dentro del subquery + índices compuestos.
    """
    personnel = _norm(personnel_no) if personnel_no else None

    pairs_q = (
        db.query(
            Ysd549.id.label("y549_id"),
            func.min(Ysd499.id).label("y499_id"),
        )
        .join(
            Ysd499,
            and_(
                Ysd549.ship_to_raw == Ysd499.customer,
                Ysd549.material_raw == Ysd499.material_raw,
            ),
        )
        .filter(
            Ysd549.ship_to_raw.isnot(None),
            Ysd549.ship_to_raw != "",
            Ysd549.material_raw.isnot(None),
            Ysd549.material_raw != "",
            Ysd499.personnel_no.isnot(None),
            Ysd499.personnel_no != "",
            _del_flag_activo(),
        )
    )

    if personnel:
        pairs_q = pairs_q.filter(Ysd499.personnel_no == personnel)

    pairs = pairs_q.group_by(Ysd549.id).subquery()

    query = (
        db.query(Ysd549, Ysd499, Usuario)
        .join(pairs, Ysd549.id == pairs.c.y549_id)
        .join(Ysd499, Ysd499.id == pairs.c.y499_id)
        .outerjoin(
            Usuario,
            and_(
                Usuario.codigo_empleado == Ysd499.personnel_no,
                Usuario.activo == True,
            ),
        )
    )

    if solo_con_usuario:
        query = query.filter(Usuario.id.isnot(None))

    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(
            Ysd549.ship_to_raw.like(like),
            Ysd549.ship_to_nombre.like(like),
            Ysd549.sold_to_nombre.like(like),
            Ysd549.material_raw.like(like),
            Ysd549.material_texto.like(like),
            Ysd499.customer_desc.like(like),
            Ysd499.personnel_no.like(like),
            Ysd499.name_of_emp.like(like),
            Ysd499.business_field.like(like),
            Usuario.nombre.like(like),
        ))

    total = db.query(func.count()).select_from(pairs).scalar() or 0
    if (q and q.strip()) or solo_con_usuario:
        total = query.count()

    sort_map = {
        "ship_to": Ysd549.ship_to_raw,
        "ship_to_nombre": Ysd549.ship_to_nombre,
        "material": Ysd549.material_raw,
        "material_nombre": Ysd549.material_texto,
        "precio_ref": Ysd549.zc56,
        "moneda": Ysd549.moneda,
        "customer": Ysd499.customer,
        "business_field": Ysd499.business_field,
        "personnel_no": Ysd499.personnel_no,
        "vendedor": Usuario.nombre,
        "name_of_emp": Ysd499.name_of_emp,
    }
    col = sort_map.get(sort_by or "", Ysd549.ship_to_raw)
    order = desc(col) if (sort_dir or "asc").lower() == "desc" else asc(col)
    page = max(1, page)
    limit = max(1, min(limit, 200))

    rows = (
        query
        .order_by(order, Ysd549.id.asc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    items: List[Dict[str, Any]] = []
    for y549, y499, usuario in rows:
        items.append({
            "id": y549.id,
            "ysd549_id": y549.id,
            "ysd499_id": y499.id,
            "ship_to": y549.ship_to_raw,
            "ship_to_nombre": y549.ship_to_nombre,
            "sold_to": y549.sold_to_raw,
            "sold_to_nombre": y549.sold_to_nombre,
            "material": y549.material_raw,
            "material_nombre": y549.material_texto or y499.material_desc,
            "precio_ref": str(y549.zc56) if y549.zc56 is not None else None,
            "moneda": y549.moneda,
            "canal_distribucion": y549.canal_distribucion,
            "customer": y499.customer,
            "customer_desc": y499.customer_desc,
            "business_field": y499.business_field,
            "sbu": y499.sbu,
            "source_plant": y499.source_plant,
            "partner_func": y499.partner_func,
            "personnel_no": _norm(y499.personnel_no),
            "name_of_emp": y499.name_of_emp,
            "vendedor_id": usuario.id if usuario else None,
            "vendedor_nombre": usuario.nombre if usuario else y499.name_of_emp,
            "vendedor_email": usuario.email if usuario else None,
            "usuario_encontrado": usuario is not None,
        })

    paginas = max(1, (total + limit - 1) // limit) if total else 1
    return {
        "registros": items,
        "total": int(total or 0),
        "paginas": paginas,
        "pagina": page,
        "limit": limit,
    }


def ensure_ysd_cruce_indexes(db: Session) -> None:
    """Normaliza claves e índices para acelerar el cruce YSD549 ↔ YSD499."""
    normalize = [
        "UPDATE ysd549 SET ship_to_raw = TRIM(ship_to_raw) WHERE ship_to_raw IS NOT NULL AND ship_to_raw <> TRIM(ship_to_raw)",
        "UPDATE ysd549 SET material_raw = TRIM(material_raw) WHERE material_raw IS NOT NULL AND material_raw <> TRIM(material_raw)",
        "UPDATE ysd499 SET customer = TRIM(customer) WHERE customer IS NOT NULL AND customer <> TRIM(customer)",
        "UPDATE ysd499 SET material_raw = TRIM(material_raw) WHERE material_raw IS NOT NULL AND material_raw <> TRIM(material_raw)",
        "UPDATE ysd499 SET personnel_no = TRIM(personnel_no) WHERE personnel_no IS NOT NULL AND personnel_no <> TRIM(personnel_no)",
    ]
    for sql in normalize:
        try:
            db.execute(text(sql))
            db.commit()
        except Exception:
            db.rollback()

    statements = [
        "CREATE INDEX ix_ysd549_ship_mat ON ysd549 (ship_to_raw, material_raw)",
        "CREATE INDEX ix_ysd499_cust_mat ON ysd499 (customer, material_raw)",
        "CREATE INDEX ix_ysd499_personnel ON ysd499 (personnel_no)",
        "CREATE INDEX ix_usuario_codigo_empleado ON usuario (codigo_empleado)",
        "CREATE INDEX ix_tabla_general_fk_cliente ON tabla_general (fk_cliente)",
        "CREATE INDEX ix_tabla_general_fk_punto ON tabla_general (fk_punto_entrega)",
        "CREATE INDEX ix_tabla_general_fk_material ON tabla_general (fk_material)",
        "CREATE INDEX ix_tabla_general_fk_vendedor ON tabla_general (fk_vendedor)",
        "CREATE INDEX ix_tabla_general_updated ON tabla_general (updated_at)",
        "CREATE INDEX ix_tabla_general_status ON tabla_general (status)",
    ]
    for sql in statements:
        try:
            db.execute(text(sql))
            db.commit()
        except Exception:
            db.rollback()
    invalidate_alcance_cache()
