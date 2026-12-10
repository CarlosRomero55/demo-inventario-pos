from dataclasses import dataclass, field

from sqlalchemy.orm import Session

from .modelos import Tienda, Usuario
from .permisos import puede
from .seguridad import Cifrador


@dataclass
class Contexto:
    """Lo que necesita un servicio: la sesión de base (ya limitada a la tienda), la tienda y quién actúa."""
    db: Session
    tienda: Tienda
    usuario: Usuario
    cifrador: Cifrador

    @property
    def rol(self) -> str:
        return self.usuario.rol

    @property
    def costos(self) -> bool:
        return puede(self.rol, "ver_costos")

    @property
    def config(self) -> dict:
        return self.tienda.config


@dataclass
class Cambios:
    """Filas nuevas o modificadas que la pantalla debe reemplazar en su copia local, por colección."""
    colecciones: dict[str, list[dict]] = field(default_factory=dict)
    eliminados: dict[str, list[int]] = field(default_factory=dict)

    def poner(self, coleccion: str, *items: dict) -> "Cambios":
        self.colecciones.setdefault(coleccion, []).extend(items)
        return self

    def quitar(self, coleccion: str, id_: int) -> "Cambios":
        self.eliminados.setdefault(coleccion, []).append(id_)
        return self

    def json(self) -> dict:
        return {"cambios": self.colecciones, "eliminados": self.eliminados}
