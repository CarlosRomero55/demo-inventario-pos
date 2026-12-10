"""Contraseñas, tokens de sesión y cifrado de datos personales."""
import base64
import hashlib
import hmac
import os
import secrets
from functools import lru_cache

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

_ph = PasswordHasher()


def hash_clave(clave: str) -> str:
    return _ph.hash(clave)


def verificar_clave(hash_: str, clave: str) -> bool:
    try:
        return _ph.verify(hash_, clave)
    except (VerificationError, InvalidHashError):
        return False


# Hash ficticio para gastar el mismo tiempo cuando el usuario no existe (no revela qué usuarios hay).
@lru_cache
def hash_señuelo() -> str:
    return _ph.hash(secrets.token_urlsafe(12))


def nuevo_token() -> str:
    return secrets.token_urlsafe(32)


def huella_token(token: str) -> str:
    """En la base solo se guarda la huella del token: si alguien lee la tabla, no puede usar las sesiones."""
    return hashlib.sha256(token.encode()).hexdigest()


class Cifrador:
    """AES-256-GCM para identificaciones de clientes + HMAC para buscarlas sin descifrar."""

    def __init__(self, clave: str):
        material = hashlib.sha256(clave.encode()).digest()
        self._aes = AESGCM(hashlib.sha256(b"cifrado" + material).digest())
        self._hmac = hashlib.sha256(b"busqueda" + material).digest()

    def cifrar(self, texto: str) -> str:
        nonce = os.urandom(12)
        return base64.b64encode(nonce + self._aes.encrypt(nonce, texto.encode(), b"identificacion")).decode()

    def descifrar(self, dato: str) -> str:
        crudo = base64.b64decode(dato)
        return self._aes.decrypt(crudo[:12], crudo[12:], b"identificacion").decode()

    def huella(self, tienda_id: int, texto: str) -> str:
        return hmac.new(self._hmac, f"{tienda_id}:{texto}".encode(), hashlib.sha256).hexdigest()
