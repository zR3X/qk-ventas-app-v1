from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List

from database import get_db
from app.models.models import Usuario, FiltroFavorito
from app.schemas.schemas import FiltroFavoritoCreate, FiltroFavoritoUpdate, FiltroFavoritoResponse
from app.services.deps import get_current_user

router = APIRouter(prefix="/api/filtros-favoritos", tags=["filtros favoritos"])


def _to_response(r: FiltroFavorito) -> FiltroFavoritoResponse:
    return FiltroFavoritoResponse(
        id=r.id,
        nombre=r.nombre,
        filtros_json=r.filtros_json,
        created_at=r.created_at.isoformat() if r.created_at else None,
    )


@router.get("/", response_model=List[FiltroFavoritoResponse])
def listar_favoritos(
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    registros = (
        db.query(FiltroFavorito)
        .filter(FiltroFavorito.fk_usuario == current_user.id)
        .order_by(FiltroFavorito.created_at.desc())
        .all()
    )
    return [_to_response(r) for r in registros]


@router.post("/", response_model=FiltroFavoritoResponse)
def crear_favorito(
    data: FiltroFavoritoCreate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    if not data.nombre.strip():
        raise HTTPException(status_code=400, detail="El nombre no puede estar vacío.")
    registro = FiltroFavorito(
        fk_usuario=current_user.id,
        nombre=data.nombre.strip(),
        filtros_json=data.filtros_json,
    )
    db.add(registro)
    db.commit()
    db.refresh(registro)
    return _to_response(registro)


@router.put("/{filtro_id}", response_model=FiltroFavoritoResponse)
def actualizar_favorito(
    filtro_id: int,
    data: FiltroFavoritoUpdate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    registro = db.query(FiltroFavorito).filter(FiltroFavorito.id == filtro_id).first()
    if not registro:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada.")
    if registro.fk_usuario != current_user.id:
        raise HTTPException(status_code=403, detail="No tienes acceso a esta plantilla.")

    if data.nombre is not None:
        if not data.nombre.strip():
            raise HTTPException(status_code=400, detail="El nombre no puede estar vacío.")
        registro.nombre = data.nombre.strip()
    if data.filtros_json is not None:
        registro.filtros_json = data.filtros_json

    db.commit()
    db.refresh(registro)
    return _to_response(registro)


@router.delete("/{filtro_id}")
def eliminar_favorito(
    filtro_id: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    registro = db.query(FiltroFavorito).filter(FiltroFavorito.id == filtro_id).first()
    if not registro:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada.")
    if registro.fk_usuario != current_user.id:
        raise HTTPException(status_code=403, detail="No tienes acceso a esta plantilla.")
    db.delete(registro)
    db.commit()
    return {"mensaje": "Plantilla eliminada"}
