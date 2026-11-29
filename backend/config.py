import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CA_FILE = os.path.join(BASE_DIR, "certs", "isrgrootx1.pem")

DB_CONFIG = {
    "host": os.environ.get("DB_HOST", "localhost"),
    "user": os.environ.get("DB_USER", "root"),
    "password": os.environ.get("DB_PASSWORD", ""),
    "port": int(os.environ.get("DB_PORT", "4000")),
    "ssl_ca": CA_FILE,
    "ssl_verify_cert": True,
    "ssl_verify_identity": True
}

DB_NAME = os.environ.get(
    "DB_NAME",
    "harvestguard_db"
)