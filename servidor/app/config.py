"""Configuración leída de variables de entorno. Ningún secreto vive en el repositorio."""
from functools import lru_cache

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Ajustes(BaseSettings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore")

    # Cadena de conexión de Neon (o de PostgreSQL local). Se normaliza al driver psycopg 3.
    database_url: str = Field(validation_alias=AliasChoices("DATABASE_URL"))
    # Llave para cifrar las identificaciones de los clientes. Cualquier texto aleatorio largo.
    clave_datos: str = Field(min_length=16, validation_alias=AliasChoices("CLAVE_DATOS"))
    entorno: str = Field("desarrollo", validation_alias=AliasChoices("APP_ENV"))
    # Modo demo: entrada con un toque, restablecer y simulación de otra caja.
    demo: bool = Field(True, validation_alias=AliasChoices("DEMO_MODE"))
    # Cada visitante recibe su propia tienda, que se borra pasado este tiempo.
    horas_tienda: int = Field(24, validation_alias=AliasChoices("HORAS_TIENDA"))
    horas_sesion: int = 12
    # Máximo de tiendas vivas a la vez (protege el espacio del plan gratuito de Neon).
    max_tiendas: int = Field(400, validation_alias=AliasChoices("MAX_TIENDAS"))

    @field_validator("database_url")
    @classmethod
    def _driver(cls, v: str) -> str:
        for prefijo in ("postgres://", "postgresql://"):
            if v.startswith(prefijo):
                return "postgresql+psycopg://" + v[len(prefijo):]
        return v

    @property
    def produccion(self) -> bool:
        return self.entorno.lower() in {"produccion", "production"}


@lru_cache
def ajustes() -> Ajustes:
    return Ajustes()  # type: ignore[call-arg]
