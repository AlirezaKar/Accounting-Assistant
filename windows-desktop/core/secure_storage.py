"""Authenticated database encryption and interoperable password-protected backups.

Windows protects the random device key with DPAPI (current user scope). The POSIX
fallback is only for development/tests and uses an owner-readable key file.
"""
import base64
import ctypes
import json
import os
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes

MAGIC = b'AA-DB-AESGCM-1\n'
BACKUP_AAD = b'Accounting-Assistant-backup-v1'
ITERATIONS = 600000


def _dpapi(data, decrypt=False):
    from ctypes import wintypes
    class Blob(ctypes.Structure):
        _fields_ = [('size', wintypes.DWORD), ('data', ctypes.POINTER(ctypes.c_ubyte))]
    buffer = ctypes.create_string_buffer(data)
    source = Blob(len(data), ctypes.cast(buffer, ctypes.POINTER(ctypes.c_ubyte)))
    target = Blob()
    if decrypt:
        ok = ctypes.windll.crypt32.CryptUnprotectData(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(target))
    else:
        ok = ctypes.windll.crypt32.CryptProtectData(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(target))
    if not ok:
        raise OSError('Windows could not unlock the database encryption key.')
    try:
        return ctypes.string_at(target.data, target.size)
    finally:
        ctypes.windll.kernel32.LocalFree(target.data)


def atomic_write(path, data):
    path = Path(path)
    temp = path.with_name(path.name + '.tmp')
    with open(temp, 'wb') as stream:
        os.chmod(temp, 0o600)
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temp, path)


class DeviceCipher:
    def __init__(self, path, encrypted_exists=False):
        key_path = Path(str(path) + '.key')
        if key_path.exists():
            stored = key_path.read_bytes()
            key = _dpapi(stored, decrypt=True) if os.name == 'nt' else stored
        else:
            if encrypted_exists:
                raise ValueError('Database encryption key is missing. Restore an encrypted backup; do not reset this database.')
            key = AESGCM.generate_key(bit_length=256)
            atomic_write(key_path, _dpapi(key) if os.name == 'nt' else key)
        self.aes = AESGCM(key)

    def encrypt(self, data):
        nonce = os.urandom(12)
        return MAGIC + nonce + self.aes.encrypt(nonce, data, MAGIC)

    def decrypt(self, data):
        if not data.startswith(MAGIC):
            raise ValueError('Unsupported encrypted database.')
        body = data[len(MAGIC):]
        return self.aes.decrypt(body[:12], body[12:], MAGIC)


def _password_key(password, salt, iterations=ITERATIONS):
    return PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=iterations).derive(password.encode('utf-8'))


def encrypt_backup(payload, password):
    if len(password) < 8:
        raise ValueError('Backup passphrase must contain at least 8 characters.')
    salt, nonce = os.urandom(16), os.urandom(12)
    ciphertext = AESGCM(_password_key(password, salt)).encrypt(nonce, json.dumps(payload, ensure_ascii=False).encode(), BACKUP_AAD)
    b64 = lambda data: base64.b64encode(data).decode('ascii')
    return dict(format='Accounting-Assistant-Encrypted', version=1, kdf='PBKDF2-SHA256', iterations=ITERATIONS,
                salt=b64(salt), nonce=b64(nonce), ciphertext=b64(ciphertext))


def decrypt_backup(payload, password):
    if payload.get('format') != 'Accounting-Assistant-Encrypted':
        return payload  # Legacy imports are migrated into encrypted local storage.
    if not password:
        raise ValueError('A backup passphrase is required.')
    if payload.get('version') != 1 or payload.get('kdf') != 'PBKDF2-SHA256' or payload.get('iterations') != ITERATIONS:
        raise ValueError('Unsupported encrypted backup format.')
    decode = lambda key: base64.b64decode(payload[key], validate=True)
    try:
        key = _password_key(password, decode('salt'))
        clear = AESGCM(key).decrypt(decode('nonce'), decode('ciphertext'), BACKUP_AAD)
        return json.loads(clear)
    except Exception as error:
        raise ValueError('Incorrect passphrase or damaged backup.') from error
