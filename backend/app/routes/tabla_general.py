from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from decimal import Decimal
from typing import Optional, List
from database import get_db
from app.models.models import Usuario, RolUsuario, TablaGeneral, StatusPrecio, Material, Cliente, PuntoEntrega, PrecioHistorial
from app.schemas.schemas import TablaGeneralCreate, TablaGeneralUpdate, TablaGeneralResponse, RevisionCreate, PrecioHistorialResponse
from app.services.deps import get_current_user, require_rol
from app.services.precio_service import obtener_costo_variable, obtener_datos_ysd549, calcular_precios, calcular_utilidades
from app.services.vendedor_ysd import (
    alcance_vendedor_ysd,
    resolver_vendedor_ysd,
    cargar_cruce_por_pares,
    listar_cruce_asignaciones_ysd,
    par_en_alcance_vendedor,
    vendedor_puede_par_cruce,
    invalidate_alcance_cache,
    get_detalle_cache,
    set_detalle_cache,
    _norm,
    _code_key,
)
from app.services.audit import registrar_auditoria

router = APIRouter(prefix="/api/tabla-general", tags=["tabla general"])


def _str_dec(val) -> Optional[str]:
    return str(val) if val is not None else None


def _status_val(status) -> str:
    return status.value if hasattr(status, "value") else str(status)


def vendedor_puede_editar_registro(
    db: Session,
    user: Usuario,
    registro: TablaGeneral,
    pares_alcance: Optional[set] = None,
) -> bool:
    """Vendedor: solo borradores propios o de su alcance YSD. Admin: siempre."""
    if user.rol == RolUsuario.administrador:
        return True
    if user.rol != RolUsuario.vendedor:
        return False
    if registro.status != StatusPrecio.borrador:
        return False
    if registro.fk_vendedor == user.id:
        return True
    if pares_alcance is None:
        alcance = alcance_vendedor_ysd(db, user.codigo_empleado)
        pares_alcance = set(alcance["pares"])
    punto = db.query(PuntoEntrega).filter(PuntoEntrega.id == registro.fk_punto_entrega).first()
    material = db.query(Material).filter(Material.id == registro.fk_material).first()
    if not punto or not material:
        return False
    ship = _norm(punto.ship_to)
    mat = _norm(material.codigo_sap)
    return bool(ship and mat and par_en_alcance_vendedor(list(pares_alcance), ship, mat))


def serialize_detalle(db: Session, r: TablaGeneral, current_user: Optional[Usuario] = None) -> dict:
    cliente = db.query(Cliente).filter(Cliente.id == r.fk_cliente).first()
    punto = db.query(PuntoEntrega).filter(PuntoEntrega.id == r.fk_punto_entrega).first()
    material = db.query(Material).filter(Material.id == r.fk_material).first()
    vendedor = db.query(Usuario).filter(Usuario.id == r.fk_vendedor).first()
    ship = _norm(punto.ship_to) if punto else ""
    mat = _norm(material.codigo_sap) if material else ""
    cruce = {}
    if ship and mat:
        cruce = cargar_cruce_por_pares(db, [(ship, mat)]).get((ship, mat), {})
    puede = False
    if current_user is not None:
        puede = vendedor_puede_editar_registro(db, current_user, r)
    return {
        "id": r.id,
        "fk_vendedor": r.fk_vendedor,
        "fk_cliente": r.fk_cliente,
        "fk_punto_entrega": r.fk_punto_entrega,
        "fk_material": r.fk_material,
        "fk_planta": r.fk_planta,
        "cliente": cliente.nombre if cliente else f"Cliente {r.fk_cliente}",
        "punto_entrega": punto.nombre if punto else f"Punto {r.fk_punto_entrega}",
        "ship_to": ship or None,
        "material": material.nombre if material else f"Material {r.fk_material}",
        "material_codigo": material.codigo_sap if material else None,
        "vendedor": vendedor.nombre if vendedor else f"Vendedor {r.fk_vendedor}",
        "moneda_base": r.moneda_base,
        "precio_base": _str_dec(r.precio_base),
        "precio_exworks_mxn": _str_dec(r.precio_exworks_mxn),
        "precio_exworks_usd": _str_dec(r.precio_exworks_usd),
        "precio_exworks_eur": _str_dec(r.precio_exworks_eur),
        "precio_exworks_yen": _str_dec(r.precio_exworks_yen),
        "costo_variable": _str_dec(r.costo_variable),
        "costo_flete": _str_dec(r.costo_flete),
        "utilidad_actual": _str_dec(r.utilidad_actual),
        "porcentaje_ganancia": _str_dec(r.porcentaje_ganancia),
        "ganancia_minima_pct": _str_dec(r.ganancia_minima_pct),
        "status": _status_val(r.status),
        "periodo_inicio": r.periodo_inicio,
        "periodo_fin": r.periodo_fin,
        "dist_ch": r.dist_ch or cruce.get("canal_distribucion"),
        "precio_actual_ysd": _str_dec(r.precio_actual_ysd) or cruce.get("precio_ref"),
        "moneda_actual_ysd": r.moneda_actual_ysd or cruce.get("moneda"),
        "precio_ref": cruce.get("precio_ref") or _str_dec(r.precio_actual_ysd),
        "moneda_ysd": cruce.get("moneda") or r.moneda_actual_ysd,
        "personnel_no": cruce.get("personnel_no"),
        "name_of_emp": cruce.get("name_of_emp"),
        "business_field": cruce.get("business_field"),
        "sbu": cruce.get("sbu"),
        "vendedor_ysd": cruce.get("vendedor_nombre"),
        "puede_editar": puede,
    }


@router.post("/")
def crear_combinacion(
    data: TablaGeneralCreate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.vendedor, RolUsuario.administrador))
):
    material = db.query(Material).filter(Material.id == data.fk_material).first()
    if not material:
        raise HTTPException(status_code=404, detail="Material no encontrado")

    punto = db.query(PuntoEntrega).filter(PuntoEntrega.id == data.fk_punto_entrega).first()

    ysd = None
    fk_vendedor = current_user.id
    if punto:
        ysd = obtener_datos_ysd549(db, punto.ship_to, material.codigo_sap)
        vendedor_ysd = resolver_vendedor_ysd(db, punto.ship_to, material.codigo_sap)
        if vendedor_ysd and vendedor_ysd.get("match") and vendedor_ysd.get("vendedor_id"):
            fk_vendedor = vendedor_ysd["vendedor_id"]

        if current_user.rol == RolUsuario.vendedor:
            ship = (punto.ship_to or "").strip()
            mat = (material.codigo_sap or "").strip()
            if not vendedor_puede_par_cruce(db, current_user, ship, mat):
                raise HTTPException(
                    status_code=403,
                    detail="Solo puedes crear combinaciones de tus clientes y materiales asignados (YSD549 ↔ YSD499)",
                )

    existente = db.query(TablaGeneral).filter(
        TablaGeneral.fk_cliente       == data.fk_cliente,
        TablaGeneral.fk_punto_entrega == data.fk_punto_entrega,
        TablaGeneral.fk_material      == data.fk_material,
        TablaGeneral.moneda_base      == data.moneda_base,
        TablaGeneral.precio_base      == data.precio_base,
        TablaGeneral.costo_flete      == data.costo_flete,
        TablaGeneral.periodo_inicio   == data.periodo_inicio,
        TablaGeneral.periodo_fin      == data.periodo_fin,
    ).first()
    if existente:
        raise HTTPException(
            status_code=400,
            detail="Ya existe una combinación idéntica. Cambia el precio, período, moneda o flete para crear una nueva."
        )

    costo_variable = obtener_costo_variable(db, material.codigo_sap)
    periodo = data.periodo_inicio or "Mar 2026"
    precios = calcular_precios(data.precio_base, data.moneda_base, periodo, db)
    precio_venta_mxn = precios["precio_exworks_mxn"]
    utilidades = calcular_utilidades(precio_venta_mxn, costo_variable or Decimal("0"), material.ganancia_minima_pct)

    registro = TablaGeneral(
        fk_vendedor=fk_vendedor,
        fk_cliente=data.fk_cliente,
        fk_punto_entrega=data.fk_punto_entrega,
        fk_material=data.fk_material,
        ganancia_minima_pct=material.ganancia_minima_pct,
        moneda_base=data.moneda_base,
        precio_base=data.precio_base,
        precio_exworks_mxn=precios["precio_exworks_mxn"],
        precio_exworks_usd=precios["precio_exworks_usd"],
        precio_exworks_eur=precios["precio_exworks_eur"],
        precio_exworks_yen=precios["precio_exworks_yen"],
        costo_flete=data.costo_flete,
        periodo_inicio=data.periodo_inicio,
        periodo_fin=data.periodo_fin,
        costo_variable=costo_variable,
        precio_venta=precio_venta_mxn,
        utilidad_actual=utilidades["utilidad_actual"],
        porcentaje_ganancia=utilidades["porcentaje_ganancia"],
        llave_completa=f"{punto.ship_to if punto else ''}{material.codigo_sap}",
        dist_ch=ysd[1] if ysd else None,
        precio_actual_ysd=ysd[0] if ysd else None,
        moneda_actual_ysd=ysd[2] if ysd else None,
        status=StatusPrecio.pendiente,
        creado_por=current_user.id
    )
    db.add(registro)
    db.flush()
    registrar_auditoria(db, current_user.id, "crear", "tabla_general", registro.id,
        f"Nueva combinación enviada a revisión: cliente {data.fk_cliente}, material {data.fk_material}")
    historial = PrecioHistorial(
        fk_tabla_general=registro.id,
        fk_cliente=data.fk_cliente,
        fk_material=data.fk_material,
        tipo='creacion',
        precio_base=data.precio_base,
        moneda_base=data.moneda_base,
        precio_exworks_mxn=precios["precio_exworks_mxn"],
        notas='Creada y enviada a revisión',
        fk_usuario=current_user.id,
    )
    db.add(historial)
    db.commit()
    invalidate_alcance_cache()
    db.refresh(registro)
    return serialize_detalle(db, registro, current_user)

@router.get("/detalle")
def listar_con_detalle(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    """
    Lista unificada: combinaciones de tabla_general + pares del cruce YSD
    (Ship To + Material asignados a vendedor) aunque aún no tengan ficha de precio.
    """
    es_admin = current_user.rol == RolUsuario.administrador
    es_vendedor = current_user.rol == RolUsuario.vendedor
    cache_key = status or "*"
    cached = get_detalle_cache(cache_key)
    if cached is not None:
        resultado = [dict(r) for r in cached]
        return _stamp_puede_editar(db, current_user, es_admin, es_vendedor, resultado)

    query = (
        db.query(TablaGeneral, Cliente, PuntoEntrega, Material, Usuario)
        .outerjoin(Cliente, Cliente.id == TablaGeneral.fk_cliente)
        .outerjoin(PuntoEntrega, PuntoEntrega.id == TablaGeneral.fk_punto_entrega)
        .outerjoin(Material, Material.id == TablaGeneral.fk_material)
        .outerjoin(Usuario, Usuario.id == TablaGeneral.fk_vendedor)
    )
    if status:
        query = query.filter(TablaGeneral.status == status)
    joined_rows = query.order_by(TablaGeneral.updated_at.desc()).all()

    precio_rows = []
    for r, cliente, punto, material, vendedor in joined_rows:
        ship = _norm(punto.ship_to) if punto else ""
        mat = _norm(material.codigo_sap) if material else ""
        status_val = r.status.value if hasattr(r.status, "value") else r.status
        precio_rows.append({
            "id": r.id,
            "fk_vendedor": r.fk_vendedor,
            "fk_cliente": r.fk_cliente,
            "fk_punto_entrega": r.fk_punto_entrega,
            "fk_material": r.fk_material,
            "cliente": cliente.nombre if cliente else f"Cliente {r.fk_cliente}",
            "punto_entrega": punto.nombre if punto else f"Punto {r.fk_punto_entrega}",
            "ship_to": ship or None,
            "material": material.nombre if material else f"Material {r.fk_material}",
            "material_codigo": material.codigo_sap if material else None,
            "vendedor": vendedor.nombre if vendedor else f"Vendedor {r.fk_vendedor}",
            "moneda_base": r.moneda_base,
            "precio_base": _str_dec(r.precio_base),
            "precio_exworks_mxn": _str_dec(r.precio_exworks_mxn),
            "precio_exworks_usd": _str_dec(r.precio_exworks_usd),
            "precio_exworks_eur": _str_dec(r.precio_exworks_eur),
            "precio_exworks_yen": _str_dec(r.precio_exworks_yen),
            "costo_variable": _str_dec(r.costo_variable),
            "costo_flete": _str_dec(r.costo_flete),
            "utilidad_actual": _str_dec(r.utilidad_actual),
            "porcentaje_ganancia": _str_dec(r.porcentaje_ganancia),
            "ganancia_minima_pct": _str_dec(r.ganancia_minima_pct),
            "status": status_val,
            "periodo_inicio": r.periodo_inicio,
            "periodo_fin": r.periodo_fin,
            "dist_ch": r.dist_ch,
            "precio_actual_ysd": _str_dec(r.precio_actual_ysd),
            "moneda_actual_ysd": r.moneda_actual_ysd,
            "precio_ref": _str_dec(r.precio_actual_ysd),
            "moneda_ysd": r.moneda_actual_ysd,
            "personnel_no": None,
            "name_of_emp": None,
            "business_field": None,
            "sbu": None,
            "vendedor_ysd": None,
            "tiene_combinacion": True,
            "origen": "precio",
            "puede_editar": False,
        })

    precios_by_key: dict = {}
    for row in precio_rows:
        k = (_code_key(row.get("ship_to")), _code_key(row.get("material_codigo")))
        if k[0] and k[1]:
            precios_by_key.setdefault(k, []).append(row)

    cruce_items = listar_cruce_asignaciones_ysd(db)

    ships_cruce = {_norm(c.get("ship_to")) for c in cruce_items if c.get("ship_to")}
    mats_cruce = {_norm(c.get("material")) for c in cruce_items if c.get("material")}
    solds_cruce = {_norm(c.get("sold_to")) for c in cruce_items if c.get("sold_to")}

    def _variants(values):
        out = set()
        for v in values:
            s = _norm(v)
            if not s:
                continue
            out.add(s)
            key = _code_key(s)
            if key:
                out.add(key)
                if key.isdigit():
                    out.add(key.zfill(8))
                    out.add(key.zfill(10))
        return list(out)

    ship_variants = _variants(ships_cruce)
    mat_variants = _variants(mats_cruce)
    sold_variants = _variants(solds_cruce)

    puntos_by_ship: dict = {}
    if ship_variants:
        for p in db.query(PuntoEntrega).filter(
            PuntoEntrega.activo == True,
            PuntoEntrega.ship_to.in_(ship_variants),
        ).all():
            puntos_by_ship[_code_key(p.ship_to)] = p

    mats_by_codigo: dict = {}
    if mat_variants:
        for m in db.query(Material).filter(
            Material.activo == True,
            Material.codigo_sap.in_(mat_variants),
        ).all():
            mats_by_codigo[_code_key(m.codigo_sap)] = m

    cli_ids_extra = {p.fk_cliente for p in puntos_by_ship.values()}
    clientes_extra = {
        c.id: c for c in db.query(Cliente).filter(Cliente.id.in_(cli_ids_extra)).all()
    } if cli_ids_extra else {}
    clientes_by_sold: dict = {}
    if sold_variants:
        for c in db.query(Cliente).filter(
            Cliente.activo == True,
            Cliente.sold_to_party.in_(sold_variants),
        ).all():
            clientes_by_sold[_code_key(c.sold_to_party)] = c

    resultado = []
    emitidos = set()

    for c in cruce_items:
        ship = _norm(c.get("ship_to"))
        mat = _norm(c.get("material"))
        if not ship or not mat:
            continue
        punto = puntos_by_ship.get(_code_key(ship))
        material = mats_by_codigo.get(_code_key(mat))
        sold = _norm(c.get("sold_to"))
        cliente = clientes_extra.get(punto.fk_cliente) if punto else None
        if not cliente and sold:
            cliente = clientes_by_sold.get(_code_key(sold))
        cliente_nombre = (
            (cliente.nombre if cliente else None)
            or c.get("sold_to_nombre")
            or c.get("ship_to_nombre")
            or c.get("customer_desc")
            or "—"
        )
        vendedor_id = c.get("vendedor_id")
        precios = precios_by_key.get((_code_key(ship), _code_key(mat)), [])
        matching = [
            p for p in precios
            if vendedor_id and p.get("fk_vendedor") == vendedor_id
        ]
        if matching:
            for p in matching:
                emitidos.add(p["id"])
                merged = dict(p)
                merged["origen"] = "ambos"
                merged["tiene_combinacion"] = True
                merged["personnel_no"] = c.get("personnel_no") or merged.get("personnel_no")
                merged["name_of_emp"] = c.get("name_of_emp") or merged.get("name_of_emp")
                merged["precio_ref"] = c.get("precio_ref") or merged.get("precio_ref")
                merged["moneda_ysd"] = c.get("moneda") or merged.get("moneda_ysd")
                merged["business_field"] = c.get("business_field") or merged.get("business_field")
                merged["sbu"] = c.get("sbu") or merged.get("sbu")
                merged["vendedor_ysd"] = c.get("vendedor_nombre") or merged.get("vendedor_ysd")
                merged["dist_ch"] = merged.get("dist_ch") or c.get("canal_distribucion")
                merged["sold_to"] = sold or merged.get("sold_to")
                resultado.append(merged)
        else:
            resultado.append({
                "id": None,
                "fk_vendedor": vendedor_id or 0,
                "fk_cliente": (punto.fk_cliente if punto else None) or (cliente.id if cliente else None),
                "fk_punto_entrega": punto.id if punto else None,
                "fk_material": material.id if material else None,
                "cliente": cliente_nombre,
                "punto_entrega": (punto.nombre if punto else None) or c.get("ship_to_nombre") or ship,
                "ship_to": ship,
                "sold_to": sold or None,
                "material": c.get("material_nombre") or mat,
                "material_codigo": mat,
                "vendedor": c.get("vendedor_nombre") or c.get("name_of_emp") or "—",
                "moneda_base": c.get("moneda"),
                "precio_base": c.get("precio_ref"),
                "precio_exworks_mxn": None,
                "precio_exworks_usd": None,
                "precio_exworks_eur": None,
                "precio_exworks_yen": None,
                "costo_variable": None,
                "costo_flete": None,
                "utilidad_actual": None,
                "porcentaje_ganancia": None,
                "ganancia_minima_pct": None,
                "status": "publicado",
                "periodo_inicio": None,
                "periodo_fin": None,
                "dist_ch": c.get("canal_distribucion"),
                "precio_actual_ysd": c.get("precio_ref"),
                "moneda_actual_ysd": c.get("moneda"),
                "precio_ref": c.get("precio_ref"),
                "moneda_ysd": c.get("moneda"),
                "personnel_no": c.get("personnel_no"),
                "name_of_emp": c.get("name_of_emp"),
                "business_field": c.get("business_field"),
                "sbu": c.get("sbu"),
                "vendedor_ysd": c.get("vendedor_nombre"),
                "tiene_combinacion": False,
                "origen": "cruce",
                "puede_editar": False,
            })

    for row in precio_rows:
        if row["id"] not in emitidos:
            resultado.append(row)

    set_detalle_cache(cache_key, resultado)
    return _stamp_puede_editar(db, current_user, es_admin, es_vendedor, [dict(r) for r in resultado])


def _stamp_puede_editar(
    db,
    current_user: Usuario,
    es_admin: bool,
    es_vendedor: bool,
    resultado: list,
):
    if es_admin:
        for row in resultado:
            row["puede_editar"] = (
                row.get("id") is not None and row.get("status") == "borrador"
            )
        return resultado
    if not es_vendedor:
        for row in resultado:
            row["puede_editar"] = False
        return resultado
    alcance = alcance_vendedor_ysd(db, current_user.codigo_empleado)
    pares_keys = {
        (_code_key(s), _code_key(m))
        for s, m in (alcance.get("pares") or [])
        if _code_key(s) and _code_key(m)
    }
    uid = current_user.id
    for row in resultado:
        if row.get("id") is None or row.get("status") != "borrador":
            row["puede_editar"] = False
            continue
        if row.get("fk_vendedor") == uid:
            row["puede_editar"] = True
            continue
        ship_k = _code_key(row.get("ship_to"))
        mat_k = _code_key(row.get("material_codigo"))
        row["puede_editar"] = bool(ship_k and mat_k and (ship_k, mat_k) in pares_keys)
    return resultado


@router.get("/pendientes/count")
def contar_pendientes(
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador)),
):
    count = db.query(TablaGeneral).filter(TablaGeneral.status == StatusPrecio.pendiente).count()
    return {"count": count}


@router.get("/pendientes")
def listar_pendientes(
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador)),
):
    registros = (
        db.query(TablaGeneral)
        .filter(TablaGeneral.status == StatusPrecio.pendiente)
        .order_by(TablaGeneral.updated_at.desc())
        .all()
    )
    return [serialize_detalle(db, r, current_user) for r in registros]


@router.post("/{registro_id}/rechazar", response_model=PrecioHistorialResponse)
def rechazar_pendiente(
    registro_id: int,
    data: RevisionCreate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador)),
):
    registro = db.query(TablaGeneral).filter(TablaGeneral.id == registro_id).first()
    if not registro:
        raise HTTPException(status_code=404, detail="Registro no encontrado")
    if registro.status != StatusPrecio.pendiente:
        raise HTTPException(status_code=400, detail="Solo se pueden rechazar solicitudes pendientes")

    registro.status = StatusPrecio.borrador
    registro.modificado_por = current_user.id
    notas = data.notas or "Solicitud rechazada — devuelta a borrador"
    historial = PrecioHistorial(
        fk_tabla_general=registro_id,
        fk_cliente=registro.fk_cliente,
        fk_material=registro.fk_material,
        tipo="revision",
        precio_base=registro.precio_base,
        moneda_base=registro.moneda_base,
        precio_exworks_mxn=registro.precio_exworks_mxn,
        notas=f"Rechazado: {notas}",
        fk_usuario=current_user.id,
    )
    db.add(historial)
    registrar_auditoria(
        db, current_user.id, "rechazar", "tabla_general", registro_id,
        f"Solicitud rechazada. {notas}",
    )
    db.commit()
    invalidate_alcance_cache()
    db.refresh(historial)
    return PrecioHistorialResponse(
        id=historial.id,
        fk_tabla_general=historial.fk_tabla_general,
        tipo=historial.tipo,
        precio_base=historial.precio_base,
        moneda_base=historial.moneda_base,
        precio_exworks_mxn=historial.precio_exworks_mxn,
        notas=historial.notas,
        fk_usuario=historial.fk_usuario,
        usuario=current_user.nombre,
        created_at=historial.created_at.isoformat() if historial.created_at else None,
    )


@router.get("/movimientos/por-cliente-material")
def movimientos_por_cliente_material(
    fk_cliente: int,
    fk_material: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    entries = (
        db.query(PrecioHistorial)
        .filter(
            PrecioHistorial.fk_cliente == fk_cliente,
            PrecioHistorial.fk_material == fk_material,
        )
        .order_by(PrecioHistorial.created_at.asc())
        .all()
    )
    result = []
    for e in entries:
        vendedor = db.query(Usuario).filter(Usuario.id == e.fk_usuario).first()
        result.append({
            "id": e.id,
            "fk_tabla_general": e.fk_tabla_general,
            "tipo": e.tipo,
            "precio_base": str(e.precio_base) if e.precio_base else None,
            "moneda_base": e.moneda_base,
            "precio_exworks_mxn": str(e.precio_exworks_mxn) if e.precio_exworks_mxn else None,
            "notas": e.notas,
            "usuario": vendedor.nombre if vendedor else f"Usuario {e.fk_usuario}",
            "created_at": e.created_at.isoformat() if e.created_at else None,
        })
    return result


@router.get("/{registro_id}")
def obtener_combinacion(
    registro_id: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    registro = db.query(TablaGeneral).filter(TablaGeneral.id == registro_id).first()
    if not registro:
        raise HTTPException(status_code=404, detail="Registro no encontrado")
    return serialize_detalle(db, registro, current_user)

@router.put("/{registro_id}")
def actualizar_combinacion(
    registro_id: int,
    data: TablaGeneralUpdate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    registro = db.query(TablaGeneral).filter(TablaGeneral.id == registro_id).first()
    if not registro:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    if current_user.rol == RolUsuario.vendedor:
        if not vendedor_puede_editar_registro(db, current_user, registro):
            raise HTTPException(
                status_code=403,
                detail="Solo puedes editar borradores de tus combinaciones o de tu alcance YSD",
            )
        if data.status and data.status not in [StatusPrecio.pendiente]:
            raise HTTPException(status_code=403, detail="Solo puedes enviar a pendiente")

    if data.precio_base is not None or data.moneda_base is not None:
        precio = data.precio_base or registro.precio_base
        moneda = data.moneda_base or registro.moneda_base
        if precio is None or moneda is None:
            raise HTTPException(status_code=400, detail="precio_base y moneda_base son requeridos")
        periodo = registro.periodo_inicio or "Mar 2026"
        precios = calcular_precios(precio, moneda, periodo, db)
        registro.precio_base = precio
        registro.moneda_base = moneda
        registro.precio_exworks_mxn = precios["precio_exworks_mxn"]
        registro.precio_exworks_usd = precios["precio_exworks_usd"]
        registro.precio_exworks_eur = precios["precio_exworks_eur"]
        registro.precio_exworks_yen = precios["precio_exworks_yen"]
        material = db.query(Material).filter(Material.id == registro.fk_material).first()
        utilidades = calcular_utilidades(
            precios["precio_exworks_mxn"],
            registro.costo_variable or Decimal("0"),
            material.ganancia_minima_pct if material else None
        )
        registro.precio_venta = precios["precio_exworks_mxn"]
        registro.utilidad_actual = utilidades["utilidad_actual"]
        registro.porcentaje_ganancia = utilidades["porcentaje_ganancia"]

    if data.status is not None:
        if data.status in (StatusPrecio.aprobado, StatusPrecio.publicado) and current_user.rol != RolUsuario.administrador:
            raise HTTPException(status_code=403, detail="Solo el administrador puede aprobar o publicar")
        if data.status == StatusPrecio.borrador and current_user.rol != RolUsuario.administrador:
            raise HTTPException(status_code=403, detail="Usa el endpoint de rechazo para devolver a borrador")
        accion_status = data.status.value if hasattr(data.status, 'value') else str(data.status)
        registrar_auditoria(db, current_user.id, accion_status, "tabla_general", registro_id,
            f"Status cambiado a {accion_status}")
        registro.status = data.status
        if data.status == StatusPrecio.aprobado:
            registro.aprobado_por = current_user.id

    if data.precio_base is not None or data.moneda_base is not None:
        registrar_auditoria(db, current_user.id, "actualizar", "tabla_general", registro_id,
            f"Precio actualizado a {registro.precio_base} {registro.moneda_base}")

    if data.periodo_inicio is not None:
        registro.periodo_inicio = data.periodo_inicio
    if data.periodo_fin is not None:
        registro.periodo_fin = data.periodo_fin
    if data.costo_flete is not None:
        registro.costo_flete = data.costo_flete

    if data.precio_base is not None or data.moneda_base is not None:
        historial = PrecioHistorial(
            fk_tabla_general=registro_id,
            fk_cliente=registro.fk_cliente,
            fk_material=registro.fk_material,
            tipo='actualizacion',
            precio_base=registro.precio_base,
            moneda_base=registro.moneda_base,
            precio_exworks_mxn=registro.precio_exworks_mxn,
            fk_usuario=current_user.id,
        )
        db.add(historial)

    registro.modificado_por = current_user.id
    db.commit()
    invalidate_alcance_cache()
    db.refresh(registro)
    return serialize_detalle(db, registro, current_user)

@router.delete("/{registro_id}")
def eliminar_combinacion(
    registro_id: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador))
):
    registro = db.query(TablaGeneral).filter(TablaGeneral.id == registro_id).first()
    if not registro:
        raise HTTPException(status_code=404, detail="Registro no encontrado")
    registrar_auditoria(db, current_user.id, "eliminar", "tabla_general", registro_id,
        f"Eliminado registro {registro_id}")
    db.delete(registro)
    db.commit()
    invalidate_alcance_cache()
    return {"mensaje": "Registro eliminado"}


@router.post("/{registro_id}/revisar", response_model=PrecioHistorialResponse)
def marcar_revisado(
    registro_id: int,
    data: RevisionCreate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    registro = db.query(TablaGeneral).filter(TablaGeneral.id == registro_id).first()
    if not registro:
        raise HTTPException(status_code=404, detail="Registro no encontrado")
    historial = PrecioHistorial(
        fk_tabla_general=registro_id,
        fk_cliente=registro.fk_cliente,
        fk_material=registro.fk_material,
        tipo='revision',
        precio_base=registro.precio_base,
        moneda_base=registro.moneda_base,
        precio_exworks_mxn=registro.precio_exworks_mxn,
        notas=data.notas,
        fk_usuario=current_user.id,
    )
    db.add(historial)
    registrar_auditoria(db, current_user.id, "revision", "tabla_general", registro_id,
        f"Precio revisado sin cambios. Notas: {data.notas or 'sin notas'}")
    db.commit()
    invalidate_alcance_cache()
    db.refresh(historial)
    return PrecioHistorialResponse(
        id=historial.id,
        fk_tabla_general=historial.fk_tabla_general,
        tipo=historial.tipo,
        precio_base=historial.precio_base,
        moneda_base=historial.moneda_base,
        precio_exworks_mxn=historial.precio_exworks_mxn,
        notas=historial.notas,
        fk_usuario=historial.fk_usuario,
        usuario=current_user.nombre,
        created_at=historial.created_at.isoformat() if historial.created_at else None,
    )


@router.get("/{registro_id}/historial", response_model=List[PrecioHistorialResponse])
def obtener_historial(
    registro_id: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    entries = (
        db.query(PrecioHistorial)
        .filter(PrecioHistorial.fk_tabla_general == registro_id)
        .order_by(PrecioHistorial.created_at.asc())
        .all()
    )
    result = []
    for e in entries:
        u = db.query(Usuario).filter(Usuario.id == e.fk_usuario).first()
        result.append(PrecioHistorialResponse(
            id=e.id,
            fk_tabla_general=e.fk_tabla_general,
            tipo=e.tipo,
            precio_base=e.precio_base,
            moneda_base=e.moneda_base,
            precio_exworks_mxn=e.precio_exworks_mxn,
            notas=e.notas,
            fk_usuario=e.fk_usuario,
            usuario=u.nombre if u else f"Usuario {e.fk_usuario}",
            created_at=e.created_at.isoformat() if e.created_at else None,
        ))
    return result