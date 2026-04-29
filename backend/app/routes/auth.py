from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from database import get_db
from app.models.models import Usuario, RolUsuario
from app.schemas.schemas import LoginRequest, TokenResponse, UsuarioCreate, UsuarioUpdate, UsuarioResponse
from app.services.security import verify_password, get_password_hash, create_access_token
from app.services.deps import get_current_user, require_rol

router = APIRouter(prefix="/api/auth", tags=["auth"])

@router.post("/login", response_model=TokenResponse)
def login(request: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(Usuario).filter(
        Usuario.email == request.email,
        Usuario.activo == True
    ).first()
    if not user or not verify_password(request.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email o contraseña incorrectos")
    token = create_access_token({"sub": str(user.id), "rol": user.rol})
    return TokenResponse(access_token=token, rol=user.rol, nombre=user.nombre, id=user.id)

@router.get("/me", response_model=UsuarioResponse)
def get_me(current_user: Usuario = Depends(get_current_user)):
    return current_user

@router.get("/usuarios", response_model=list[UsuarioResponse])
def listar_usuarios(
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador))
):
    return db.query(Usuario).all()

@router.post("/usuarios", response_model=UsuarioResponse)
def crear_usuario(
    data: UsuarioCreate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador))
):
    existing = db.query(Usuario).filter(Usuario.email == data.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="El email ya está registrado")
    usuario = Usuario(
        codigo_empleado=data.codigo_empleado,
        nombre=data.nombre,
        email=data.email,
        password_hash=get_password_hash(data.password),
        rol=data.rol,
        creado_por=current_user.id
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    return usuario

@router.put("/usuarios/{usuario_id}", response_model=UsuarioResponse)
def actualizar_usuario(
    usuario_id: int,
    data: UsuarioUpdate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador))
):
    usuario = db.query(Usuario).filter(Usuario.id == usuario_id).first()
    if not usuario:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if data.nombre is not None:
        usuario.nombre = data.nombre
    if data.email is not None:
        usuario.email = data.email
    if data.rol is not None:
        usuario.rol = data.rol
    if data.activo is not None:
        usuario.activo = data.activo
    if data.password is not None:
        usuario.password_hash = get_password_hash(data.password)
    if data.codigo_empleado is not None:
        usuario.codigo_empleado = data.codigo_empleado
    db.commit()
    db.refresh(usuario)
    return usuario

@router.delete("/usuarios/{usuario_id}")
def desactivar_usuario(
    usuario_id: int,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador))
):
    if usuario_id == current_user.id:
        raise HTTPException(status_code=400, detail="No puedes desactivarte a ti mismo")
    usuario = db.query(Usuario).filter(Usuario.id == usuario_id).first()
    if not usuario:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    usuario.activo = False
    db.commit()
    return {"mensaje": f"Usuario {usuario.nombre} desactivado"}