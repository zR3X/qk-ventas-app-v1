from sqlalchemy.orm import Session
from app.models.models import AuditLog


def registrar_auditoria(
    db: Session,
    fk_usuario: int,
    accion: str,
    tabla_afectada: str,
    registro_id: int | None = None,
    descripcion: str | None = None,
):
    log = AuditLog(
        fk_usuario=fk_usuario,
        accion=accion,
        tabla_afectada=tabla_afectada,
        registro_id=registro_id,
        descripcion=descripcion,
    )
    db.add(log)
