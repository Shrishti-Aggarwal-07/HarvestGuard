import mysql.connector
from config import DB_CONFIG, DB_NAME

try:
    connection = mysql.connector.connect(
        **DB_CONFIG,
        database=DB_NAME
    )

    if connection.is_connected():
        print("Successfully connected to HarvestGuard database!")

except mysql.connector.Error as error:
    print("Database connection failed:", error)

finally:
    if "connection" in locals() and connection.is_connected():
        connection.close()