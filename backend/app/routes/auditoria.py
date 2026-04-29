from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from database import get_db
from app.models.models import AuditLog, Usuario, RolUsuario
from app.services.deps import require_rol

router = APIRouter(prefix="/api/auditoria", tags=["auditoria"])

@router.get("/")
def listar_logs(
    limit: int = 50,
    offset: int = 0,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador))
):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).offset(offset).limit(limit).all()
    resultado = []
    for log in logs:
        usuario = db.query(Usuario).filter(Usuario.id == log.fk_usuario).first()
        resultado.append({
            "id": log.id,
            "usuario": usuario.nombre if usuario else f"Usuario {log.fk_usuario}",
            "accion": log.accion,
            "tabla_afectada": log.tabla_afectada,
            "registro_id": log.registro_id,
            "descripcion": log.descripcion,
            "created_at": log.created_at.isoformat() if log.created_at else None,
        })
    return resultado