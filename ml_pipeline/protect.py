"""
Namaa — encryption of shipped model artefacts.
gzip -> AES-256-GCM, key = PBKDF2-HMAC-SHA256(deployment licence, random salt, 150 000 iterations).
The browser decrypts in memory only (WebCrypto) after the licence/deployment check in licence.ts.

Honest limitation: any key that a static, offline web app can use is ultimately present in the shipped
bundle. This layer prevents casual copying / scraping of the model files and proves provenance; it is NOT
equivalent to server-side secrecy. See docs/SOURCES_AND_ARCHITECTURE.md §IP.
"""
import base64, gzip, json, os, sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, "frontend", "public", "models")
LICENCE = "NAMAA|SYS|NAMAA-01|2026"   # must equal frontend/src/security/licence.ts
ITER = 150_000


def encrypt_file(name):
    src = os.path.join(MODELS, name + ".json")
    if not os.path.exists(src):  # re-encrypt from the retained plain export
        src = os.path.join(ROOT, "data", "processed", name + ".plain.json")
    raw = open(src, "rb").read()
    salt, iv = os.urandom(16), os.urandom(12)
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=ITER).derive(LICENCE.encode())
    ct = AESGCM(key).encrypt(iv, gzip.compress(raw, 9), name.encode())  # AAD binds file name
    env = {"v": 1, "alg": "AES-256-GCM", "kdf": "PBKDF2-SHA256", "iter": ITER, "aad": name,
           "salt": base64.b64encode(salt).decode(), "iv": base64.b64encode(iv).decode(),
           "ct": base64.b64encode(ct).decode()}
    with open(os.path.join(MODELS, name + ".enc.json"), "w") as f:
        json.dump(env, f)
    dst = os.path.join(ROOT, "data", "processed", name + ".plain.json")
    if os.path.abspath(src) != os.path.abspath(dst):
        os.replace(src, dst)
    print(name, len(raw), "->", os.path.getsize(os.path.join(MODELS, name + ".enc.json")))


if __name__ == "__main__":
    for n in sys.argv[1:] or ["engine1", "engine2"]:
        encrypt_file(n)
