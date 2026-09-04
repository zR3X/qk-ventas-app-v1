from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    SECRET_KEY: str = "clave_secreta_ventas_precios_kao_2026"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    DATABASE_URL: str = "sqlite:///./ventas_precios.db"
    PORT: int = 4006

    # Correo OAuth2 (Microsoft 365 / Graph) — notificaciones@kao.com
    MAIL_FROM: str = "notificaciones@kao.com"
    MAIL_FROM_NAME: str = "QUIMI-KAO Ventas Precios"
    AZURE_TENANT_ID: str = ""
    AZURE_CLIENT_ID: str = ""
    AZURE_CLIENT_SECRET: str = ""
    MAIL_ENABLED: bool = False
    APP_PUBLIC_URL: str = "http://10.55.1.160:4006"

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
