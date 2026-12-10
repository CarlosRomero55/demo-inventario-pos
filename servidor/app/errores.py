class ErrorNegocio(Exception):
    """Regla de negocio incumplida: se responde con el mensaje tal cual, en español, al usuario."""

    def __init__(self, mensaje: str, estado: int = 400):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.estado = estado


def prohibido(mensaje: str = "Tu rol no tiene permiso para esta acción.") -> ErrorNegocio:
    return ErrorNegocio(mensaje, 403)


def no_encontrado(mensaje: str) -> ErrorNegocio:
    return ErrorNegocio(mensaje, 404)
