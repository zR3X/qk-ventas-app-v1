from datetime import datetime, timedelta, timezone
import hashlib
import logging
import secrets
import string

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from database import get_db
from app.models.models import Usuario, RolUsuario, Ysd499
from app.schemas.schemas import (
    LoginRequest, TokenResponse, UsuarioCreate, UsuarioUpdate, UsuarioResponse,
    ForgotPasswordRequest, ResetPasswordRequest, ChangePasswordRequest, MessageResponse,
)
from app.services.security import verify_password, get_password_hash, create_access_token
from app.services.deps import get_current_user, require_rol
from app.services.audit import registrar_auditoria
from app.services.email_service import mail_configured, send_reset_code

router = APIRouter(prefix="/api/auth", tags=["auth"])
logger = logging.getLogger(__name__)

DEFAULT_IMPORT_PASSWORD = "123456"
RESET_CODE_MINUTES = 5
GENERIC_RESET_MSG = (
    "Si el usuario existe y tiene un correo válido, recibirás un código de verificación."
)


def _email_from_codigo(codigo: str) -> str:
    clean = "".join(c for c in codigo.strip().lower() if c.isalnum() or c in "._-")
    return f"{clean}@kao.local" if clean else "sin-codigo@kao.local"


def _login_codigo_candidates(raw: str) -> list[str]:
    """Variantes de código empleado (ceros a la izquierda) para login flexible."""
    s = (raw or "").strip()
    if not s:
        return []
    keys = {s}
    digits = s.lstrip("0") or "0" if s.isdigit() else ""
    if s.isdigit():
        keys.add(digits)
        keys.add(digits.zfill(8))
        keys.add(digits.zfill(10))
        keys.add(s.zfill(8))
        keys.add(s.zfill(10))
    return [x for x in keys if x]


def _find_user_for_login(db: Session, identifier: str) -> Usuario | None:
    ident = (identifier or "").strip()
    if not ident:
        return None
    user = (
        db.query(Usuario)
        .filter(Usuario.email == ident, Usuario.activo == True)
        .first()
    )
    if user:
        return user
    user = (
        db.query(Usuario)
        .filter(Usuario.email.ilike(ident), Usuario.activo == True)
        .first()
    )
    if user:
        return user
    candidates = _login_codigo_candidates(ident)
    if not candidates:
        return None
    return (
        db.query(Usuario)
        .filter(Usuario.codigo_empleado.in_(candidates), Usuario.activo == True)
        .first()
    )


RESET_CODE_LENGTH = 10


def _generate_reset_code() -> str:
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(RESET_CODE_LENGTH))


def _hash_reset_code(codigo: str) -> str:
    return hashlib.sha256(codigo.strip().encode()).hexdigest()


def _reset_code_valido(user: Usuario, codigo: str) -> bool:
    if not user.reset_codigo_hash or not user.reset_codigo_expira:
        return False
    exp = user.reset_codigo_expira
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) > exp:
        return False
    return _hash_reset_code(codigo) == user.reset_codigo_hash


def _clear_reset_code(user: Usuario) -> None:
    user.reset_codigo_hash = None
    user.reset_codigo_expira = None


def _email_entregable(email: str | None) -> bool:
    e = (email or "").strip().lower()
    if not e or "@" not in e:
        return False
    if e.endswith("@kao.local"):
        return False
    return True


@router.post("/login", response_model=TokenResponse)
def login(request: LoginRequest, db: Session = Depends(get_db)):
    user = _find_user_for_login(db, request.email)
    if not user or not verify_password(request.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Usuario o contraseña incorrectos")
    token = create_access_token({"sub": str(user.id), "rol": user.rol})
    return TokenResponse(
        access_token=token,
        rol=user.rol,
        nombre=user.nombre,
        id=user.id,
        codigo_empleado=user.codigo_empleado,
    )


@router.post("/olvide-contrasena", response_model=MessageResponse)
def olvide_contrasena(request: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Envía código de verificación al correo; la contraseña se define en el login."""
    if not mail_configured():
        raise HTTPException(
            status_code=503,
            detail="El envío de correo no está configurado. Contacta al administrador.",
        )

    user = _find_user_for_login(db, request.email)
    if not user or not _email_entregable(user.email):
        return MessageResponse(mensaje=GENERIC_RESET_MSG)

    codigo = _generate_reset_code()
    user.reset_codigo_hash = _hash_reset_code(codigo)
    user.reset_codigo_expira = datetime.now(timezone.utc) + timedelta(minutes=RESET_CODE_MINUTES)

    try:
        send_reset_code(user.email, user.nombre, codigo, RESET_CODE_MINUTES)
    except Exception:
        _clear_reset_code(user)
        db.commit()
        logger.exception("Error enviando código de restablecimiento a %s", user.email)
        raise HTTPException(
            status_code=502,
            detail="No se pudo enviar el correo. Intenta más tarde o contacta al administrador.",
        )

    db.commit()
    registrar_auditoria(
        db, user.id, "actualizar", "usuario", user.id,
        "Código de restablecimiento de contraseña enviado",
    )
    db.commit()
    return MessageResponse(mensaje=GENERIC_RESET_MSG)


@router.post("/restablecer-contrasena", response_model=TokenResponse)
def restablecer_contrasena(request: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Valida código del correo y establece la nueva contraseña; devuelve sesión."""
    if len(request.password_nueva.strip()) < 6:
        raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 6 caracteres")

    user = _find_user_for_login(db, request.email)
    if not user or not _reset_code_valido(user, request.codigo):
        raise HTTPException(
            status_code=400,
            detail="Código inválido, ya usado o expirado. Solicita uno nuevo.",
        )

    # Un solo uso: se invalida de inmediato al restablecer
    user.password_hash = get_password_hash(request.password_nueva)
    _clear_reset_code(user)
    db.commit()
    registrar_auditoria(
        db, user.id, "actualizar", "usuario", user.id,
        "Contraseña restablecida con código de verificación",
    )
    db.commit()

    token = create_access_token({"sub": str(user.id), "rol": user.rol})
    return TokenResponse(
        access_token=token,
        rol=user.rol,
        nombre=user.nombre,
        id=user.id,
        codigo_empleado=user.codigo_empleado,
    )


@router.post("/cambiar-contrasena", response_model=MessageResponse)
def cambiar_contrasena(
    request: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user),
):
    if len(request.password_nueva.strip()) < 6:
        raise HTTPException(status_code=400, detail="La nueva contraseña debe tener al menos 6 caracteres")
    if request.password_actual == request.password_nueva:
        raise HTTPException(status_code=400, detail="La nueva contraseña debe ser diferente a la actual")
    if not verify_password(request.password_actual, current_user.password_hash):
        raise HTTPException(status_code=400, detail="La contraseña actual no es correcta")

    current_user.password_hash = get_password_hash(request.password_nueva)
    db.commit()
    registrar_auditoria(
        db, current_user.id, "actualizar", "usuario", current_user.id,
        "Contraseña actualizada por el usuario",
    )
    db.commit()
    return MessageResponse(mensaje="Contraseña actualizada correctamente")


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


def _norm_codigo(codigo: str | None) -> str:
    """Normaliza Personnel No. / codigo_empleado para comparar sin pisar existentes."""
    return (codigo or "").strip()[:20]


@router.post("/usuarios/importar-ysd499")
@router.post("/usuarios/importar_ysd499")
def importar_usuarios_ysd499(
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(require_rol(RolUsuario.administrador)),
):
    """
    Toma Personnel No. + Name of employee únicos de YSD499
    y crea SOLO los usuarios cuyo código aún no exista.
    Nunca actualiza email, contraseña, nombre ni rol de usuarios existentes.
    """
    rows = (
        db.query(Ysd499.personnel_no, Ysd499.name_of_emp)
        .filter(
            Ysd499.personnel_no.isnot(None),
            Ysd499.personnel_no != "",
            Ysd499.name_of_emp.isnot(None),
            Ysd499.name_of_emp != "",
        )
        .distinct()
        .all()
    )

    por_codigo: dict[str, str] = {}
    for codigo, nombre in rows:
        code = _norm_codigo(codigo)
        name = (nombre or "").strip()
        if not code or not name:
            continue
        if code not in por_codigo:
            por_codigo[code] = name

    # Códigos ya en /usuarios → se omiten (no se tocan correo/contraseña/datos)
    existentes_codigo = {
        _norm_codigo(u.codigo_empleado)
        for u in db.query(Usuario).all()
        if _norm_codigo(u.codigo_empleado)
    }
    existentes_email = {
        (u.email or "").strip().lower()
        for u in db.query(Usuario).all()
        if u.email
    }

    creados = []
    omitidos = 0
    password_hash = get_password_hash(DEFAULT_IMPORT_PASSWORD)

    for codigo, nombre in sorted(por_codigo.items(), key=lambda x: x[0]):
        if codigo in existentes_codigo:
            omitidos += 1
            continue

        email = _email_from_codigo(codigo)
        if email in existentes_email:
            base = email.split("@")[0]
            n = 2
            while f"{base}{n}@kao.local" in existentes_email:
                n += 1
            email = f"{base}{n}@kao.local"

        usuario = Usuario(
            codigo_empleado=codigo,
            nombre=nombre[:150],
            email=email,
            password_hash=password_hash,
            rol=RolUsuario.vendedor,
            activo=True,
            creado_por=current_user.id,
        )
        db.add(usuario)
        existentes_codigo.add(codigo)
        existentes_email.add(email)
        creados.append({"codigo_empleado": codigo, "nombre": nombre, "email": email})

    if creados:
        db.flush()
        registrar_auditoria(
            db, current_user.id, "importar", "usuario", None,
            f"Importados {len(creados)} usuarios desde YSD499 ({omitidos} omitidos por código existente)",
        )
        db.commit()
    else:
        db.rollback()

    return {
        "mensaje": (
            f"Importación YSD499: {len(creados)} creados, "
            f"{omitidos} omitidos (código ya existía; no se modificó correo ni contraseña)"
        ),
        "creados": len(creados),
        "omitidos": omitidos,
        "total_ysd499": len(por_codigo),
        "password_temporal": DEFAULT_IMPORT_PASSWORD if creados else None,
        "usuarios": creados[:50],
    }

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