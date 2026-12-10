"""Conexión a PostgreSQL y aislamiento por tienda.

Cada petición de un usuario:
  1. busca su sesión (tabla sin RLS, solo la ve el dueño de la base),
  2. cambia al rol `pos_app` (sin privilegios de dueño ni BYPASSRLS) y
  3. fija `app.tienda_id` para *esta* transacción.

Desde ahí, las políticas de Row-Level Security de PostgreSQL solo dejan ver y escribir filas de esa tienda,
aunque el código olvide filtrar. Al terminar la transacción, el rol y la tienda se reinician solos.
"""
from collections.abc import Iterator

from fastapi import Request
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

ROL_APP = "pos_app"


def crear_fabrica(url: str) -> sessionmaker[Session]:
    motor = create_engine(url, pool_pre_ping=True, pool_size=5, max_overflow=5, pool_recycle=300)
    return sessionmaker(bind=motor, expire_on_commit=False, autoflush=True)


def fijar_tienda(db: Session, tienda_id: int, *, como_app: bool = True) -> None:
    """Limita la transacción actual a una tienda. Debe llamarse antes de tocar datos de la tienda."""
    if como_app:
        db.execute(text(f"SET LOCAL ROLE {ROL_APP}"))
    db.execute(text("SELECT set_config('app.tienda_id', :t, true)"), {"t": str(int(tienda_id))})


def obtener_db(request: Request) -> Iterator[Session]:
    db = request.app.state.fabrica()
    try:
        yield db
    finally:
        db.close()
