from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from database import get_db
from app.models.models import AuditLog, Usuario, RolUsuario
from app.services.deps import require_rol

router = APIRouter(prefix="/api/auditoria", tags=["auditoria"])


@router.get("/")
def listar_logs(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    accion: Optional[str] = None,
    tabla: Optional[str] = None,
    q: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador)),
):
    query = db.query(AuditLog).outerjoin(Usuario, Usuario.id == AuditLog.fk_usuario)

    if accion:
        query = query.filter(AuditLog.accion == accion.strip().lower())
    if tabla:
        query = query.filter(AuditLog.tabla_afectada == tabla.strip())
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(or_(
            AuditLog.descripcion.ilike(term),
            AuditLog.accion.ilike(term),
            AuditLog.tabla_afectada.ilike(term),
            Usuario.nombre.ilike(term),
        ))

    total = query.count()
    logs = (
        query
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    items = []
    for log in logs:
        usuario = db.query(Usuario).filter(Usuario.id == log.fk_usuario).first()
        items.append({
            "id": log.id,
            "usuario": usuario.nombre if usuario else f"Usuario {log.fk_usuario}",
            "accion": log.accion,
            "tabla_afectada": log.tabla_afectada,
            "registro_id": log.registro_id,
            "descripcion": log.descripcion,
            "created_at": log.created_at.isoformat() if log.created_at else None,
        })

    return {"total": total, "items": items, "limit": limit, "offset": offset}
