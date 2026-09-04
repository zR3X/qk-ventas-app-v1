from pydantic import BaseModel
from typing import Optional
from decimal import Decimal
from app.models.models import RolUsuario, StatusPrecio

class LoginRequest(BaseModel):
    email: str
    password: str


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    email: str
    codigo: str
    password_nueva: str


class ChangePasswordRequest(BaseModel):
    password_actual: str
    password_nueva: str


class MessageResponse(BaseModel):
    mensaje: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    rol: str
    nombre: str
    id: int
    codigo_empleado: Optional[str] = None

class UsuarioCreate(BaseModel):
    codigo_empleado: Optional[str] = None
    nombre: str
    email: str
    password: str
    rol: RolUsuario

class UsuarioUpdate(BaseModel):
    codigo_empleado: Optional[str] = None
    nombre: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    rol: Optional[RolUsuario] = None
    activo: Optional[bool] = None

class UsuarioResponse(BaseModel):
    id: int
    codigo_empleado: Optional[str] = None
    nombre: str
    email: str
    rol: RolUsuario
    activo: bool

    class Config:
        from_attributes = True

class TablaGeneralCreate(BaseModel):
    fk_cliente: int
    fk_punto_entrega: int
    fk_material: int
    moneda_base: str
    precio_base: Decimal
    costo_flete: Decimal
    periodo_inicio: Optional[str] = None
    periodo_fin: Optional[str] = None

class TablaGeneralUpdate(BaseModel):
    moneda_base: Optional[str] = None
    precio_base: Optional[Decimal] = None
    costo_flete: Optional[Decimal] = None
    periodo_inicio: Optional[str] = None
    periodo_fin: Optional[str] = None
    status: Optional[StatusPrecio] = None

class TablaGeneralResponse(BaseModel):
    id: int
    fk_vendedor: int
    fk_cliente: int
    fk_punto_entrega: int
    fk_material: int
    fk_planta: Optional[int] = None
    moneda_base: Optional[str]
    precio_base: Optional[Decimal]
    precio_exworks_mxn: Optional[Decimal]
    precio_exworks_usd: Optional[Decimal]
    precio_exworks_eur: Optional[Decimal]
    precio_exworks_yen: Optional[Decimal]
    costo_variable: Optional[Decimal]
    utilidad_actual: Optional[Decimal]
    porcentaje_ganancia: Optional[Decimal]
    ganancia_minima_pct: Optional[Decimal]
    status: StatusPrecio
    periodo_inicio: Optional[str]
    periodo_fin: Optional[str]
    dist_ch: Optional[str]
    precio_actual_ysd: Optional[Decimal]
    moneda_actual_ysd: Optional[str]

    class Config:
        from_attributes = True

class FiltroFavoritoCreate(BaseModel):
    nombre: str
    filtros_json: str

class FiltroFavoritoUpdate(BaseModel):
    nombre: Optional[str] = None
    filtros_json: Optional[str] = None

class FiltroFavoritoResponse(BaseModel):
    id: int
    nombre: str
    filtros_json: str
    created_at: Optional[str] = None

    class Config:
        from_attributes = True

class RevisionCreate(BaseModel):
    notas: Optional[str] = None

class PrecioHistorialResponse(BaseModel):
    id: int
    fk_tabla_general: int
    tipo: str
    precio_base: Optional[Decimal] = None
    moneda_base: Optional[str] = None
    precio_exworks_mxn: Optional[Decimal] = None
    notas: Optional[str] = None
    fk_usuario: int
    usuario: Optional[str] = None
    created_at: Optional[str] = None

    class Config:
        from_attributes = True