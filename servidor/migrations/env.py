from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine

from app.config import Ajustes
from app.modelos import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _url() -> str:
    url = config.attributes.get("url")
    if url:
        return url
    from pydantic import ValidationError
    try:
        return Ajustes().database_url  # type: ignore[call-arg]
    except ValidationError:
        import os
        datos = {"DATABASE_URL": os.environ["DATABASE_URL"], "CLAVE_DATOS": "x" * 16}
        return Ajustes.model_validate(datos).database_url


def run_migrations_online() -> None:
    motor = create_engine(_url())
    with motor.connect() as conexion:
        context.configure(connection=conexion, target_metadata=target_metadata, compare_type=True)
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
