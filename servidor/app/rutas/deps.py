from collections.abc import Iterator

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from ..contexto import Contexto
from ..db import fijar_tienda, obtener_db
from ..errores import ErrorNegocio
from ..modelos import Tienda, Usuario
from ..servicios.tiendas import sesion_por_token

COOKIE_SESION = "pos_sesion"
COOKIE_TIENDA = "pos_tienda"


def contexto(request: Request, db: Session = Depends(obtener_db)) -> Iterator[Contexto]:
    """Sesión válida → transacción limitada a su tienda con el rol `pos_app` (RLS)."""
    s = sesion_por_token(db, request.cookies.get(COOKIE_SESION))
    if s is None:
        raise ErrorNegocio("Tu sesión terminó. Vuelve a entrar.", 401)
    fijar_tienda(db, s.tienda_id)
    usuario, tienda = db.get(Usuario, s.usuario_id), db.get(Tienda, s.tienda_id)
    if usuario is None or not usuario.activo or tienda is None:
        raise ErrorNegocio("Tu sesión terminó. Vuelve a entrar.", 401)
    yield Contexto(db=db, tienda=tienda, usuario=usuario, cifrador=request.app.state.cifrador)
