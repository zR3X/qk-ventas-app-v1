from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database import engine, Base
from app.models.models import *
from app.services.security import get_password_hash
from database import SessionLocal
from app.models.models import Usuario, RolUsuario, Planta
from app.routes import auth, catalogos, tabla_general, archivos, tipos_cambio, auditoria, simulacion

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Ventas Precios API",
    version="2.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5174", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(catalogos.router)
app.include_router(tabla_general.router)
app.include_router(archivos.router)
app.include_router(tipos_cambio.router)
app.include_router(auditoria.router)
app.include_router(simulacion.router)


@app.on_event("startup")
def startup_event():
    db = SessionLocal()
    try:
        admin = db.query(Usuario).filter(Usuario.email == "admin@kao.com").first()
        if not admin:
            admin = Usuario(
                codigo_empleado="00000001",
                nombre="Administrador Sistema",
                email="admin@kao.com",
                password_hash=get_password_hash("Admin1234!"),
                rol=RolUsuario.administrador
            )
            db.add(admin)

        for codigo, nombre in [("M100", "Planta M100"), ("M120", "Planta M120"), ("M121", "Planta M121")]:
            planta = db.query(Planta).filter(Planta.codigo == codigo).first()
            if not planta:
                db.add(Planta(codigo=codigo, nombre=nombre))

        db.commit()
    finally:
        db.close()

@app.get("/api/health")
def health():
    return {"status": "ok", "version": "2.0.0"}