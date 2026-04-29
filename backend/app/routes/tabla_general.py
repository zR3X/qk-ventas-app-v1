from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from decimal import Decimal
from typing import Optional
from database import get_db
from app.models.models import Usuario, RolUsuario, TablaGeneral, StatusPrecio, Material, Cliente, PuntoEntrega, Planta
from app.schemas.schemas import TablaGeneralCreate, TablaGeneralUpdate, TablaGeneralResponse
from app.services.deps import get_current_user, require_rol
from app.services.precio_service import obtener_costo_variable, obtener_datos_ysd549, calcular_precios, calcular_utilidades
from app.services.audit import registrar_auditoria

router = APIRouter(prefix="/api/tabla-general", tags=["tabla general"])

@router.post("/", response_model=TablaGeneralResponse)
def crear_combinacion(
    data: TablaGeneralCreate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.vendedor, RolUsuario.administrador))
):
    existente = db.query(TablaGeneral).filter(
        TablaGeneral.fk_vendedor      == current_user.id,
        TablaGeneral.fk_cliente       == data.fk_cliente,
        TablaGeneral.fk_punto_entrega == data.fk_punto_entrega,
        TablaGeneral.fk_material      == data.fk_material,
        TablaGeneral.fk_planta        == data.fk_planta,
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

    material = db.query(Material).filter(Material.id == data.fk_material).first()
    if not material:
        raise HTTPException(status_code=404, detail="Material no encontrado")

    planta = db.query(Planta).filter(Planta.id == data.fk_planta).first()
    punto = db.query(PuntoEntrega).filter(PuntoEntrega.id == data.fk_punto_entrega).first()

    costo_variable = obtener_costo_variable(db, material.codigo_sap, planta.codigo if planta else "")
    periodo = data.periodo_inicio or "Mar 2026"
    precios = calcular_precios(data.precio_base, data.moneda_base, periodo, db)
    precio_venta_mxn = precios["precio_exworks_mxn"]
    utilidades = calcular_utilidades(precio_venta_mxn, costo_variable or Decimal("0"), material.ganancia_minima_pct)

    ysd = None
    if punto:
        ysd = obtener_datos_ysd549(db, punto.ship_to, material.codigo_sap)

    registro = TablaGeneral(
        fk_planta=data.fk_planta,
        fk_vendedor=current_user.id,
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
        status=StatusPrecio.borrador,
        creado_por=current_user.id
    )
    db.add(registro)
    db.flush()
    registrar_auditoria(db, current_user.id, "crear", "tabla_general", registro.id,
        f"Nueva combinación: cliente {data.fk_cliente}, material {data.fk_material}")
    db.commit()
    db.refresh(registro)
    return registro

@router.get("/detalle")
def listar_con_detalle(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    query = db.query(TablaGeneral)
    if status:
        query = query.filter(TablaGeneral.status == status)
    registros = query.order_by(TablaGeneral.updated_at.desc()).all()

    resultado = []
    for r in registros:
        cliente = db.query(Cliente).filter(Cliente.id == r.fk_cliente).first()
        punto = db.query(PuntoEntrega).filter(PuntoEntrega.id == r.fk_punto_entrega).first()
        material = db.query(Material).filter(Material.id == r.fk_material).first()
        planta = db.query(Planta).filter(Planta.id == r.fk_planta).first()
        vendedor = db.query(Usuario).filter(Usuario.id == r.fk_vendedor).first()
        resultado.append({
            "id": r.id,
            "fk_vendedor": r.fk_vendedor,
            "cliente": cliente.nombre if cliente else f"Cliente {r.fk_cliente}",
            "punto_entrega": punto.nombre if punto else f"Punto {r.fk_punto_entrega}",
            "material": material.nombre if material else f"Material {r.fk_material}",
            "material_codigo": material.codigo_sap if material else None,
            "planta": planta.codigo if planta else f"Planta {r.fk_planta}",
            "vendedor": vendedor.nombre if vendedor else f"Vendedor {r.fk_vendedor}",
            "moneda_base": r.moneda_base,
            "precio_base": str(r.precio_base) if r.precio_base else None,
            "precio_exworks_mxn": str(r.precio_exworks_mxn) if r.precio_exworks_mxn else None,
            "precio_exworks_usd": str(r.precio_exworks_usd) if r.precio_exworks_usd else None,
            "precio_exworks_eur": str(r.precio_exworks_eur) if r.precio_exworks_eur else None,
            "precio_exworks_yen": str(r.precio_exworks_yen) if r.precio_exworks_yen else None,
            "costo_variable": str(r.costo_variable) if r.costo_variable else None,
            "utilidad_actual": str(r.utilidad_actual) if r.utilidad_actual else None,
            "porcentaje_ganancia": str(r.porcentaje_ganancia) if r.porcentaje_ganancia else None,
            "ganancia_minima_pct": str(r.ganancia_minima_pct) if r.ganancia_minima_pct else None,
            "status": r.status,
            "periodo_inicio": r.periodo_inicio,
            "periodo_fin": r.periodo_fin,
        })
    return resultado

@router.get("/{registro_id}", response_model=TablaGeneralResponse)
def obtener_combinacion(
    registro_id: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    registro = db.query(TablaGeneral).filter(TablaGeneral.id == registro_id).first()
    if not registro:
        raise HTTPException(status_code=404, detail="Registro no encontrado")
    if current_user.rol == RolUsuario.vendedor and registro.fk_vendedor != current_user.id:
        raise HTTPException(status_code=403, detail="No tienes acceso a este registro")
    return registro

@router.put("/{registro_id}", response_model=TablaGeneralResponse)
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
        if registro.fk_vendedor != current_user.id:
            raise HTTPException(status_code=403, detail="No tienes acceso")
        if registro.status not in [StatusPrecio.borrador]:
            raise HTTPException(status_code=400, detail="Solo puedes editar borradores")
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
        if data.status == StatusPrecio.aprobado and current_user.rol != RolUsuario.administrador:
            raise HTTPException(status_code=403, detail="Solo el administrador puede aprobar")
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

    registro.modificado_por = current_user.id
    db.commit()
    db.refresh(registro)
    return registro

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
    return {"mensaje": "Registro eliminado"}