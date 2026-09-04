from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from app.models.models import Cliente, PuntoEntrega, Material, Planta, Usuario, RolUsuario
from app.services.deps import get_current_user
from app.services.vendedor_ysd import (
    resolver_vendedor_ysd,
    listar_cruce_vendedor_ysd,
    alcance_vendedor_ysd,
    vendedor_puede_par_cruce,
    invalidate_alcance_cache,
    _norm,
    _code_key,
)

router = APIRouter(prefix="/api/catalogos", tags=["catalogos"])


def _es_vendedor(user: Usuario) -> bool:
    return user.rol == RolUsuario.vendedor


# ── GET ────────────────────────────────────────────────────────────────────────

@router.get("/clientes")
def listar_clientes(db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    query = db.query(Cliente).filter(Cliente.activo == True)

    if _es_vendedor(current_user):
        alcance = alcance_vendedor_ysd(db, current_user.codigo_empleado)
        ship_tos = alcance["ship_tos"]
        if not ship_tos:
            return []
        ship_keys = {_code_key(s) for s in ship_tos}
        puntos = db.query(PuntoEntrega).filter(PuntoEntrega.activo == True).all()
        ids = {
            p.fk_cliente for p in puntos
            if _code_key(p.ship_to) in ship_keys
        }
        if not ids:
            return []
        query = query.filter(Cliente.id.in_(list(ids)))

    clientes = query.order_by(Cliente.nombre).all()
    return [{"id": c.id, "nombre": c.nombre, "codigo": c.sold_to_party} for c in clientes]

@router.get("/puntos-entrega")
def listar_puntos(cliente_id: Optional[int] = None, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    query = db.query(PuntoEntrega).filter(PuntoEntrega.activo == True)
    if cliente_id:
        query = query.filter(PuntoEntrega.fk_cliente == cliente_id)

    if _es_vendedor(current_user):
        alcance = alcance_vendedor_ysd(db, current_user.codigo_empleado)
        ship_tos = alcance["ship_tos"]
        if not ship_tos:
            return []
        ship_keys = {_code_key(s) for s in ship_tos}
        puntos = [p for p in query.order_by(PuntoEntrega.nombre).all() if _code_key(p.ship_to) in ship_keys]
        return [{"id": p.id, "nombre": p.nombre, "codigo": p.ship_to, "fk_cliente": p.fk_cliente} for p in puntos]

    puntos = query.order_by(PuntoEntrega.nombre).all()
    return [{"id": p.id, "nombre": p.nombre, "codigo": p.ship_to, "fk_cliente": p.fk_cliente} for p in puntos]

@router.get("/materiales")
def listar_materiales(
    punto_id: Optional[int] = None,
    cliente_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    query = db.query(Material).filter(Material.activo == True)

    if _es_vendedor(current_user):
        alcance = alcance_vendedor_ysd(db, current_user.codigo_empleado)
        mats = set(alcance["materiales"])
        if punto_id:
            punto = db.query(PuntoEntrega).filter(PuntoEntrega.id == punto_id).first()
            if not punto:
                return []
            ship_key = _code_key(punto.ship_to)
            mats = {m for s, m in alcance["pares"] if _code_key(s) == ship_key}
        elif cliente_id:
            puntos = (
                db.query(PuntoEntrega)
                .filter(
                    PuntoEntrega.fk_cliente == cliente_id,
                    PuntoEntrega.activo == True,
                )
                .all()
            )
            ships = {_code_key(p.ship_to) for p in puntos if p.ship_to}
            mats = {m for s, m in alcance["pares"] if _code_key(s) in ships}
        if not mats:
            return []
        mat_keys = {_code_key(m) for m in mats}
        materiales = [
            m for m in query.order_by(Material.nombre).all()
            if _code_key(m.codigo_sap) in mat_keys
        ]
        return [{"id": m.id, "nombre": m.nombre, "codigo": m.codigo_sap} for m in materiales]

    materiales = query.order_by(Material.nombre).all()
    return [{"id": m.id, "nombre": m.nombre, "codigo": m.codigo_sap} for m in materiales]

@router.get("/plantas")
def listar_plantas(db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    plantas = db.query(Planta).filter(Planta.activo == True).all()
    return [{"id": p.id, "nombre": p.codigo, "codigo": p.codigo} for p in plantas]


@router.get("/vendedor-ysd")
def obtener_vendedor_ysd(
    punto_id: Optional[int] = None,
    material_id: Optional[int] = None,
    ship_to: Optional[str] = None,
    material: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    """
    Resuelve vendedor cruzando YSD549 (Ship To + Material)
    con YSD499 (Customer + Material → Personnel No.).
    """
    ship = (ship_to or "").strip()
    mat = (material or "").strip()

    if punto_id and not ship:
        punto = db.query(PuntoEntrega).filter(PuntoEntrega.id == punto_id).first()
        if not punto:
            raise HTTPException(status_code=404, detail="Punto de entrega no encontrado")
        ship = punto.ship_to or ""

    if material_id and not mat:
        material_row = db.query(Material).filter(Material.id == material_id).first()
        if not material_row:
            raise HTTPException(status_code=404, detail="Material no encontrado")
        mat = material_row.codigo_sap or ""

    if not ship or not mat:
        raise HTTPException(status_code=400, detail="Se requiere Ship To y Material")

    result = resolver_vendedor_ysd(db, ship, mat)
    return result or {
        "match": False,
        "motivo": "Sin coincidencia",
        "ship_to": ship,
        "material": mat,
    }


@router.get("/cruce-vendedor-ysd")
def listar_cruce_vendedor(
    q: Optional[str] = None,
    page: int = 1,
    limit: int = 50,
    sort_by: Optional[str] = None,
    sort_dir: Optional[str] = "asc",
    solo_con_usuario: bool = False,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    """
    Tabla filtrada: YSD549 Ship To + Material = YSD499 Customer + Material,
    con datos del vendedor (Personnel No. / usuario).
    """
    personnel = None
    if current_user.rol == RolUsuario.vendedor and current_user.codigo_empleado:
        personnel = current_user.codigo_empleado

    return listar_cruce_vendedor_ysd(
        db,
        q=q,
        page=page,
        limit=limit,
        sort_by=sort_by,
        sort_dir=sort_dir or "asc",
        solo_con_usuario=solo_con_usuario,
        personnel_no=personnel,
    )

# ── POST ───────────────────────────────────────────────────────────────────────

class NuevoCliente(BaseModel):
    sold_to_party: str
    nombre: str

class NuevoPunto(BaseModel):
    ship_to: str
    nombre: str
    fk_cliente: int

class NuevoMaterial(BaseModel):
    codigo_sap: str
    nombre: str


class AsegurarDesdeCruce(BaseModel):
    ship_to: str
    material: str
    sold_to: Optional[str] = None
    cliente_nombre: Optional[str] = None
    punto_nombre: Optional[str] = None
    material_nombre: Optional[str] = None


def _find_cliente(db: Session, sold_to: str) -> Optional[Cliente]:
    sold = _norm(sold_to)
    if not sold:
        return None
    hit = db.query(Cliente).filter(Cliente.sold_to_party == sold).first()
    if hit:
        return hit
    key = _code_key(sold)
    for c in db.query(Cliente).filter(Cliente.activo == True).all():
        if _code_key(c.sold_to_party) == key:
            return c
    return None


def _find_punto(db: Session, ship_to: str) -> Optional[PuntoEntrega]:
    ship = _norm(ship_to)
    if not ship:
        return None
    hit = db.query(PuntoEntrega).filter(PuntoEntrega.ship_to == ship).first()
    if hit:
        return hit
    key = _code_key(ship)
    for p in db.query(PuntoEntrega).filter(PuntoEntrega.activo == True).all():
        if _code_key(p.ship_to) == key:
            return p
    return None


def _find_material(db: Session, codigo: str) -> Optional[Material]:
    code = _norm(codigo)
    if not code:
        return None
    hit = db.query(Material).filter(Material.codigo_sap == code).first()
    if hit:
        return hit
    key = _code_key(code)
    for m in db.query(Material).filter(Material.activo == True).all():
        if _code_key(m.codigo_sap) == key:
            return m
    return None


@router.post("/asegurar-desde-cruce")
def asegurar_desde_cruce(
    data: AsegurarDesdeCruce,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    """
    Resuelve (o crea) Cliente + Ship To + Material a partir de códigos del cruce YSD,
    para poder abrir el formulario de nueva combinación precargado.
    """
    ship = _norm(data.ship_to)
    mat = _norm(data.material)
    if not ship or not mat:
        raise HTTPException(status_code=400, detail="ship_to y material son requeridos")

    if _es_vendedor(current_user):
        if not vendedor_puede_par_cruce(db, current_user, ship, mat):
            raise HTTPException(
                status_code=403,
                detail="Esa combinación Ship To + Material no está en tu alcance YSD",
            )

    sold = _norm(data.sold_to) or ship
    cliente = _find_cliente(db, sold)
    if not cliente and sold != ship:
        cliente = _find_cliente(db, ship)
    if not cliente:
        cliente = Cliente(
            sold_to_party=sold,
            nombre=_norm(data.cliente_nombre) or sold,
            activo=True,
        )
        db.add(cliente)
        db.flush()

    punto = _find_punto(db, ship)
    if not punto:
        punto = PuntoEntrega(
            ship_to=ship,
            nombre=_norm(data.punto_nombre) or ship,
            fk_cliente=cliente.id,
            activo=True,
        )
        db.add(punto)
        db.flush()
    elif punto.fk_cliente != cliente.id:
        # Reusar punto existente aunque el sold_to resuelto sea distinto
        cliente = db.query(Cliente).filter(Cliente.id == punto.fk_cliente).first() or cliente

    material = _find_material(db, mat)
    if not material:
        material = Material(
            codigo_sap=mat,
            nombre=_norm(data.material_nombre) or mat,
            activo=True,
        )
        db.add(material)
        db.flush()

    db.commit()
    invalidate_alcance_cache()
    db.refresh(cliente)
    db.refresh(punto)
    db.refresh(material)

    return {
        "cliente": {"id": cliente.id, "nombre": cliente.nombre, "codigo": cliente.sold_to_party},
        "punto": {
            "id": punto.id,
            "nombre": punto.nombre,
            "codigo": punto.ship_to,
            "fk_cliente": punto.fk_cliente,
        },
        "material": {"id": material.id, "nombre": material.nombre, "codigo": material.codigo_sap},
    }


@router.post("/clientes")
def crear_cliente(data: NuevoCliente, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    if db.query(Cliente).filter(Cliente.sold_to_party == data.sold_to_party.strip()).first():
        raise HTTPException(status_code=400, detail=f"El Sold To '{data.sold_to_party}' ya existe")
    c = Cliente(sold_to_party=data.sold_to_party.strip(), nombre=data.nombre.strip())
    db.add(c); db.commit(); db.refresh(c)
    return {"id": c.id, "nombre": c.nombre, "codigo": c.sold_to_party}

@router.post("/puntos-entrega")
def crear_punto(data: NuevoPunto, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    if db.query(PuntoEntrega).filter(PuntoEntrega.ship_to == data.ship_to.strip()).first():
        raise HTTPException(status_code=400, detail=f"El Ship To '{data.ship_to}' ya existe")
    p = PuntoEntrega(ship_to=data.ship_to.strip(), nombre=data.nombre.strip(), fk_cliente=data.fk_cliente)
    db.add(p); db.commit(); db.refresh(p)
    return {"id": p.id, "nombre": p.nombre, "codigo": p.ship_to}

@router.post("/materiales")
def crear_material(data: NuevoMaterial, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    if db.query(Material).filter(Material.codigo_sap == data.codigo_sap.strip()).first():
        raise HTTPException(status_code=400, detail=f"El código SAP '{data.codigo_sap}' ya existe")
    m = Material(codigo_sap=data.codigo_sap.strip(), nombre=data.nombre.strip())
    db.add(m); db.commit(); db.refresh(m)
    return {"id": m.id, "nombre": m.nombre, "codigo": m.codigo_sap}