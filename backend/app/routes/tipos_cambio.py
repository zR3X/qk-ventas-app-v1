from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional
from database import get_db
from app.models.models import TipoCambio, RolUsuario
from app.services.deps import get_current_user, require_rol
from app.models.models import Usuario
from app.services.audit import registrar_auditoria
from pydantic import BaseModel
from decimal import Decimal

router = APIRouter(prefix="/api/tipos-cambio", tags=["tipos de cambio"])

class TipoCambioCreate(BaseModel):
    periodo: str
    moneda: str
    tasa: Decimal

@router.get("/")
def listar(periodo: Optional[str] = None, db: Session = Depends(get_db), current_user: Usuario = Depends(get_current_user)):
    query = db.query(TipoCambio)
    if periodo:
        query = query.filter(TipoCambio.periodo == periodo)
    return query.order_by(TipoCambio.periodo.desc(), TipoCambio.moneda).all()

@router.post("/")
def crear_o_actualizar(
    data: TipoCambioCreate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador, RolUsuario.actualizador_simulacion))
):
    existente = db.query(TipoCambio).filter(
        TipoCambio.periodo == data.periodo,
        TipoCambio.moneda == data.moneda
    ).first()
    if existente:
        existente.tasa = data.tasa
        existente.cargado_por = current_user.id
        registrar_auditoria(db, current_user.id, "actualizar", "tipo_cambio", existente.id,
            f"Tasa {data.moneda} actualizada a {data.tasa} para {data.periodo}")
    else:
        nuevo = TipoCambio(
            periodo=data.periodo,
            moneda=data.moneda,
            tasa=data.tasa,
            cargado_por=current_user.id
        )
        db.add(nuevo)
        db.flush()
        registrar_auditoria(db, current_user.id, "crear", "tipo_cambio", nuevo.id,
            f"Tasa {data.moneda} = {data.tasa} para {data.periodo}")
    db.commit()
    return {"mensaje": f"Tipo de cambio {data.moneda} actualizado para {data.periodo}"}