import os
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from database import engine, Base
from app.models.models import *
from app.services.security import get_password_hash
from database import SessionLocal
from app.models.models import Usuario, RolUsuario, Planta
from app.routes import auth, catalogos, tabla_general, archivos, tipos_cambio, auditoria, simulacion, filtros_favoritos

Base.metadata.create_all(bind=engine)


def _ensure_simulacion_columns():
    from sqlalchemy import inspect, text
    insp = inspect(engine)
    if "simulacion" not in insp.get_table_names():
        return
    existing = {c["name"] for c in insp.get_columns("simulacion")}
    dialect = engine.dialect.name
    extras = [
        ("val_class", "VARCHAR(50)"),
        ("val_class_descrip", "VARCHAR(200)"),
        ("pro_type", "VARCHAR(50)"),
        ("pro_type_descrip", "VARCHAR(200)"),
        ("base_unit", "VARCHAR(20)"),
        ("fixed_cost_actual", "NUMERIC(18,6)"),
        ("variable_cost_actual", "NUMERIC(18,6)"),
        ("full_cost_actual", "NUMERIC(18,6)"),
        ("fixed_cost_esperado", "NUMERIC(18,6)"),
        ("var_variable", "NUMERIC(18,6)"),
    ]
    with engine.begin() as conn:
        for col, typ in extras:
            if col in existing:
                continue
            if dialect == "sqlite":
                conn.execute(text(f"ALTER TABLE simulacion ADD COLUMN {col} {typ}"))
            else:
                conn.execute(text(f"ALTER TABLE simulacion ADD COLUMN {col} {typ} NULL"))


_ensure_simulacion_columns()


def _ensure_usuario_reset_columns():
    from sqlalchemy import inspect, text
    insp = inspect(engine)
    if "usuario" not in insp.get_table_names():
        return
    existing = {c["name"] for c in insp.get_columns("usuario")}
    dialect = engine.dialect.name
    extras = [
        ("reset_codigo_hash", "VARCHAR(256)"),
        ("reset_codigo_expira", "DATETIME"),
    ]
    with engine.begin() as conn:
        for col, typ in extras:
            if col in existing:
                continue
            if dialect == "sqlite":
                conn.execute(text(f"ALTER TABLE usuario ADD COLUMN {col} {typ}"))
            else:
                conn.execute(text(f"ALTER TABLE usuario ADD COLUMN {col} {typ} NULL"))


_ensure_usuario_reset_columns()

app = FastAPI(
    title="Ventas Precios API",
    version="2.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:3000",
        "http://10.55.1.160:4006",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=800)

app.include_router(auth.router)
app.include_router(catalogos.router)
app.include_router(tabla_general.router)
app.include_router(archivos.router)
app.include_router(tipos_cambio.router)
app.include_router(auditoria.router)
app.include_router(simulacion.router)
app.include_router(filtros_favoritos.router)


@app.on_event("startup")
def startup_event():
    db = SessionLocal()
    try:
        # Dev: usuario admin / contraseña admin
        admin = (
            db.query(Usuario)
            .filter(Usuario.email.in_(["admin", "admin@kao.com"]))
            .first()
        )
        if not admin:
            admin = Usuario(
                codigo_empleado="00000001",
                nombre="Administrador Sistema",
                email="admin",
                password_hash=get_password_hash("admin"),
                rol=RolUsuario.administrador,
            )
            db.add(admin)
        else:
            admin.email = "admin"
            admin.password_hash = get_password_hash("admin")
            admin.rol = RolUsuario.administrador
            if not admin.activo:
                admin.activo = True

        for codigo, nombre in [("M100", "Planta M100"), ("M120", "Planta M120"), ("M121", "Planta M121")]:
            planta = db.query(Planta).filter(Planta.codigo == codigo).first()
            if not planta:
                db.add(Planta(codigo=codigo, nombre=nombre))

        db.commit()
    finally:
        db.close()

    try:
        from app.services.vendedor_ysd import ensure_ysd_cruce_indexes
        db_idx = SessionLocal()
        try:
            ensure_ysd_cruce_indexes(db_idx)
        finally:
            db_idx.close()
    except Exception:
        pass

@app.get("/api/health")
def health():
    return {"status": "ok", "version": "2.0.0"}


# ---------------------------------------------------------------------------
# Servir frontend (dist/) como archivos estáticos + SPA fallback
# ---------------------------------------------------------------------------
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"

if FRONTEND_DIST.exists():
    # Montar assets estáticos (JS, CSS, imágenes, etc.)
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    # Servir archivos estáticos adicionales (favicon, etc.) si existen
    for static_file in FRONTEND_DIST.iterdir():
        if static_file.is_file():

            def _make_file_response(filepath: Path):
                def _serve():
                    return FileResponse(str(filepath))
                return _serve

            app.get(f"/{static_file.name}", include_in_schema=False)(_make_file_response(static_file))

    # SPA catch-all: cualquier ruta que no sea /api/* devuelve index.html
    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa_serve(full_path: str, request: Request):
        candidate = FRONTEND_DIST / full_path
        if candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))