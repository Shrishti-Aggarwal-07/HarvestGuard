import os

DB_CONFIG = {
    "host": os.environ.get("DB_HOST", "localhost"),
    "user": os.environ.get("DB_USER", "root"),
    "password": os.environ.get("DB_PASSWORD", ""),
    "port": int(os.environ.get("DB_PORT", "3306")),
    "ssl_verify_cert": True,
    "ssl_verify_identity": True
}

DB_NAME = os.environ.get(
    "DB_NAME",
    "harvestguard_db"
)