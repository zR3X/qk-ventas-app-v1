from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    SECRET_KEY: str = "clave_secreta_ventas_precios_kao_2026"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    DATABASE_URL: str = "sqlite:///./ventas_precios.db"

    class Config:
        env_file = ".env"

settings = Settings()
