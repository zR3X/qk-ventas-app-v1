from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from app.models.models import Cliente, PuntoEntrega, Material, Planta
from app.services.deps import get_current_user
from app.models.models import Usuario

router = APIRouter(prefix="/api/catalogos", tags=["catalogos"])

# ── GET ────────────────────────────────────────────────────────────────────────

@router.get("/clientes")
def listar_clientes(db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    clientes = db.query(Cliente).filter(Cliente.activo == True).order_by(Cliente.nombre).all()
    return [{"id": c.id, "nombre": c.nombre, "codigo": c.sold_to_party} for c in clientes]

@router.get("/puntos-entrega")
def listar_puntos(cliente_id: Optional[int] = None, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    query = db.query(PuntoEntrega).filter(PuntoEntrega.activo == True)
    if cliente_id:
        query = query.filter(PuntoEntrega.fk_cliente == cliente_id)
    puntos = query.order_by(PuntoEntrega.nombre).all()
    return [{"id": p.id, "nombre": p.nombre, "codigo": p.ship_to} for p in puntos]

@router.get("/materiales")
def listar_materiales(db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    materiales = db.query(Material).filter(Material.activo == True).order_by(Material.nombre).all()
    return [{"id": m.id, "nombre": m.nombre, "codigo": m.codigo_sap} for m in materiales]

@router.get("/plantas")
def listar_plantas(db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    plantas = db.query(Planta).filter(Planta.activo == True).all()
    return [{"id": p.id, "nombre": p.codigo, "codigo": p.codigo} for p in plantas]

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