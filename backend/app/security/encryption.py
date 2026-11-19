"""
AES-256-GCM encryption for backup files.
Matches the client-side secure-storage.js format so backups are interoperable.
"""

import json
import base64
import os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes

ITERATIONS = 600000


def _derive_key(password: str, salt: bytes) -> bytes:
    kdf = PBKDF2HMAC(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        iterations=ITERATIONS,
    )
    return kdf.derive(password.encode("utf-8"))


def encrypt_backup(payload: dict, password: str) -> str:
    """Encrypt a JSON-serializable dict with AES-256-GCM using a password."""
    if len(password) < 8:
        raise ValueError("Backup passphrase must contain at least 8 characters.")

    salt = os.urandom(16)
    nonce = os.urandom(12)
    key = _derive_key(password, salt)

    aesgcm = AESGCM(key)
    plaintext = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    ciphertext = aesgcm.encrypt(nonce, plaintext, None)

    result = {
        "format": "Accounting-Assistant-Encrypted",
        "version": 1,
        "kdf": "PBKDF2-SHA256",
        "iterations": ITERATIONS,
        "salt": base64.b64encode(salt).decode("utf-8"),
        "nonce": base64.b64encode(nonce).decode("utf-8"),
        "ciphertext": base64.b64encode(ciphertext).decode("utf-8"),
    }
    return json.dumps(result)


def decrypt_backup(raw: str, password: str) -> str:
    """Decrypt an encrypted backup string, returns plaintext JSON string."""
    payload = json.loads(raw)

    if payload.get("format") != "Accounting-Assistant-Encrypted":
        return raw  # Not encrypted, return as-is

    if payload.get("version") != 1 or payload.get("kdf") != "PBKDF2-SHA256":
        raise ValueError("Unsupported encrypted backup format.")

    salt = base64.b64decode(payload["salt"])
    nonce = base64.b64decode(payload["nonce"])
    ciphertext = base64.b64decode(payload["ciphertext"])
    iterations = payload.get("iterations", ITERATIONS)

    key = _derive_key(password, salt)
    aesgcm = AESGCM(key)

    plaintext = aesgcm.decrypt(nonce, ciphertext, None)
    return plaintext.decode("utf-8")