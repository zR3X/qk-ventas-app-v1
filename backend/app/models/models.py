from decimal import Decimal
from datetime import datetime
from typing import Optional
import enum

from sqlalchemy import String, Boolean, Numeric, DateTime, Enum, Text
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func
from database import Base


class RolUsuario(str, enum.Enum):
    vendedor = "vendedor"
    administrador = "administrador"
    actualizador_precio = "actualizador_precio"
    actualizador_simulacion = "actualizador_simulacion"


class StatusPrecio(str, enum.Enum):
    borrador = "borrador"
    pendiente = "pendiente"
    aprobado = "aprobado"
    publicado = "publicado"


class Usuario(Base):
    __tablename__ = "usuario"
    id              : Mapped[int]                  = mapped_column(primary_key=True, index=True)
    codigo_empleado : Mapped[Optional[str]]        = mapped_column(String(20), unique=True, nullable=True)
    nombre          : Mapped[str]                  = mapped_column(String(150), nullable=False)
    email           : Mapped[str]                  = mapped_column(String(200), unique=True, nullable=False)
    password_hash   : Mapped[str]                  = mapped_column(String(256), nullable=False)
    rol             : Mapped[RolUsuario]           = mapped_column(Enum(RolUsuario), nullable=False)
    activo          : Mapped[Optional[bool]]       = mapped_column(Boolean, default=True)
    creado_por      : Mapped[Optional[int]]        = mapped_column(nullable=True)
    created_at      : Mapped[Optional[datetime]]   = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at      : Mapped[Optional[datetime]]   = mapped_column(DateTime(timezone=True), server_default=func.now())


class Cliente(Base):
    __tablename__ = "cliente"
    id            : Mapped[int]                = mapped_column(primary_key=True, index=True)
    sold_to_party : Mapped[str]                = mapped_column(String(20), unique=True, nullable=False)
    nombre        : Mapped[str]                = mapped_column(String(200), nullable=False)
    activo        : Mapped[Optional[bool]]     = mapped_column(Boolean, default=True)
    created_at    : Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PuntoEntrega(Base):
    __tablename__ = "punto_entrega"
    id         : Mapped[int]                = mapped_column(primary_key=True, index=True)
    ship_to    : Mapped[str]                = mapped_column(String(20), unique=True, nullable=False)
    nombre     : Mapped[str]                = mapped_column(String(200), nullable=False)
    fk_cliente : Mapped[int]                = mapped_column(nullable=False)
    activo     : Mapped[Optional[bool]]     = mapped_column(Boolean, default=True)
    created_at : Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Material(Base):
    __tablename__ = "material"
    id                  : Mapped[int]                    = mapped_column(primary_key=True, index=True)
    codigo_sap          : Mapped[str]                    = mapped_column(String(20), unique=True, nullable=False)
    nombre              : Mapped[str]                    = mapped_column(String(300), nullable=False)
    unidad_medida       : Mapped[Optional[str]]          = mapped_column(String(10))
    ganancia_minima_pct : Mapped[Optional[Decimal]]      = mapped_column(Numeric(8, 4))
    activo              : Mapped[Optional[bool]]         = mapped_column(Boolean, default=True)
    created_at          : Mapped[Optional[datetime]]     = mapped_column(DateTime(timezone=True), server_default=func.now())


class Planta(Base):
    __tablename__ = "planta"
    id     : Mapped[int]            = mapped_column(primary_key=True, index=True)
    codigo : Mapped[str]            = mapped_column(String(10), unique=True, nullable=False)
    nombre : Mapped[str]            = mapped_column(String(100), nullable=False)
    activo : Mapped[Optional[bool]] = mapped_column(Boolean, default=True)


class TablaGeneral(Base):
    __tablename__ = "tabla_general"
    id                     : Mapped[int]                = mapped_column(primary_key=True, index=True)
    fk_vendedor            : Mapped[int]                = mapped_column(nullable=False)
    fk_cliente             : Mapped[int]                = mapped_column(nullable=False)
    fk_punto_entrega       : Mapped[int]                = mapped_column(nullable=False)
    fk_material            : Mapped[int]                = mapped_column(nullable=False)
    fk_planta              : Mapped[int]                = mapped_column(nullable=False)
    moneda_base            : Mapped[Optional[str]]      = mapped_column(String(10))
    precio_base            : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6))
    precio_exworks_mxn     : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6))
    precio_exworks_usd     : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6))
    precio_exworks_eur     : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6))
    precio_exworks_yen     : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6))
    costo_flete            : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6))
    periodo_inicio         : Mapped[Optional[str]]      = mapped_column(String(20))
    periodo_fin            : Mapped[Optional[str]]      = mapped_column(String(20))
    status                 : Mapped[Optional[StatusPrecio]] = mapped_column(Enum(StatusPrecio), default=StatusPrecio.borrador)
    costo_variable         : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6))
    precio_venta           : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6))
    utilidad_actual        : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6))
    porcentaje_ganancia    : Mapped[Optional[Decimal]]  = mapped_column(Numeric(10, 6))
    ganancia_minima_pct    : Mapped[Optional[Decimal]]  = mapped_column(Numeric(8, 4))
    dist_ch                : Mapped[Optional[str]]      = mapped_column(String(10))
    precio_actual_ysd      : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6))
    moneda_actual_ysd      : Mapped[Optional[str]]      = mapped_column(String(10))
    llave_completa         : Mapped[Optional[str]]      = mapped_column(String(100))
    creado_por             : Mapped[int]                = mapped_column(nullable=False)
    modificado_por         : Mapped[Optional[int]]      = mapped_column(nullable=True)
    aprobado_por           : Mapped[Optional[int]]      = mapped_column(nullable=True)
    created_at             : Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at             : Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Ysd549(Base):
    __tablename__ = "ysd549"
    id                 : Mapped[int]                = mapped_column(primary_key=True, index=True)
    llave_sap          : Mapped[str]                = mapped_column(String(50), unique=True, nullable=False)
    ship_to_raw        : Mapped[Optional[str]]      = mapped_column(String(20))
    ship_to_nombre     : Mapped[Optional[str]]      = mapped_column(String(200))
    sold_to_raw        : Mapped[Optional[str]]      = mapped_column(String(20))
    sold_to_nombre     : Mapped[Optional[str]]      = mapped_column(String(200))
    material_raw       : Mapped[Optional[str]]      = mapped_column(String(20))
    material_texto     : Mapped[Optional[str]]      = mapped_column(String(300))
    zc56               : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6))
    canal_distribucion : Mapped[Optional[str]]      = mapped_column(String(10))
    moneda             : Mapped[Optional[str]]      = mapped_column(String(10))
    cargado_por        : Mapped[int]                = mapped_column(nullable=False)
    created_at         : Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Simulacion(Base):
    __tablename__ = "simulacion"
    id                      : Mapped[int]                = mapped_column(primary_key=True, index=True)
    llave_sap               : Mapped[str]                = mapped_column(String(50), nullable=False)
    material_raw            : Mapped[Optional[str]]      = mapped_column(String(20))
    material_descripcion    : Mapped[Optional[str]]      = mapped_column(String(300))
    planta_raw              : Mapped[Optional[str]]      = mapped_column(String(20))
    periodo                 : Mapped[Optional[str]]      = mapped_column(String(20))
    total_stock             : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 4), default=0)
    costo_variable_esperado : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6), default=0)
    costo_total_esperado    : Mapped[Optional[Decimal]]  = mapped_column(Numeric(18, 6), default=0)
    cargado_por             : Mapped[int]                = mapped_column(nullable=False)
    created_at              : Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class TipoCambio(Base):
    __tablename__ = "tipo_cambio"
    id          : Mapped[int]                = mapped_column(primary_key=True, index=True)
    periodo     : Mapped[str]                = mapped_column(String(20), nullable=False)
    moneda      : Mapped[str]                = mapped_column(String(10), nullable=False)
    tasa        : Mapped[Decimal]            = mapped_column(Numeric(18, 6), nullable=False)
    cargado_por : Mapped[int]                = mapped_column(nullable=False)
    created_at  : Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AuditLog(Base):
    __tablename__ = "audit_log"
    id             : Mapped[int]             = mapped_column(primary_key=True, index=True)
    fk_usuario     : Mapped[int]             = mapped_column(nullable=False)
    accion         : Mapped[str]             = mapped_column(String(50), nullable=False)
    tabla_afectada : Mapped[Optional[str]]   = mapped_column(String(100))
    registro_id    : Mapped[Optional[int]]   = mapped_column()
    descripcion    : Mapped[Optional[str]]   = mapped_column(Text)
    created_at     : Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), server_default=func.now())
