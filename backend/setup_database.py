import sys
import mysql.connector
from mysql.connector import Error
from config import DB_CONFIG, DB_NAME

# (mandi_id, name, latitude, longitude, location, coordinate_status) - from Member 4
MANDIS = [
    (1, "Nashik APMC", 19.9974533, 73.7898023, "Panchavati, Nashik", "approximate"),
    (2, "Lasalgaon APMC", 20.1406, 74.2238, "Kotamgaon Road, Lasalgaon", "approximate market area"),
    (3, "Pimpalgaon Baswant APMC", 20.170410, 73.992350, "Pimpalgaon Baswant, Nashik", "town location"),
    (4, "Satana APMC", 20.59152, 74.20765, "Market Yard, Satana", "market coordinates listed"),
    (5, "Malegaon APMC", 20.5574, 74.5281, "Camp Road, Malegaon", "approximate market area"),
    (6, "Yeola APMC", 20.0431, 74.4892, "Yeola-Manmad Road, Yeola", "approximate market area"),
    (7, "Sinnar APMC", 19.8458, 74.0047, "Sinnar Market Yard", "approximate market area"),
    (8, "Chandwad APMC", 20.3285, 74.2445, "Chandwad Road, Bajartal", "approximate market area"),
    (9, "Deola APMC", 20.4565, 74.2125, "Deola, Nashik", "approximate market area"),
    (10, "Dindori APMC", 20.2021, 73.8412, "New Market Yard, Dindori", "approximate market area"),
    (11, "Kalwan APMC", 20.4915, 74.0555, "Kalwan Market Yard", "approximate market area"),
    (12, "Manmad APMC", 20.2535, 74.4375, "Market Yard, Chandwad Road, Manmad", "approximate market area"),
]
# Mandi operational thresholds in tonnes per day.
# Reported values and estimates are identified by their source.

MANDI_CAPACITIES = {
    1: (95.0, "estimated_20pct_allcrop"),
    2: (78.0, "reported_tomato_max"),
    3: (4000.0, "reported_peak_tomato"),
    4: (90.0, "estimated_20pct_allcrop"),
    5: (65.0, "estimated_20pct_allcrop"),
    6: (5.0, "estimated_minimum_proxy"),
    7: (5.0, "estimated_minimum_proxy"),
    8: (6.0, "estimated_20pct_allcrop"),
    9: (20.0, "estimated_20pct_allcrop"),
    10: (5.0, "estimated_minimum_proxy"),
    11: (40.0, "estimated_20pct_allcrop"),
    12: (6.0, "estimated_20pct_allcrop")
}


def setup_database(reset=False):
    conn = None
    cur = None
    try:
        conn = mysql.connector.connect(**DB_CONFIG)
        cur = conn.cursor()

        if reset:
            cur.execute(f"DROP DATABASE IF EXISTS {DB_NAME}")
            print("Old database dropped.")

        cur.execute(f"CREATE DATABASE IF NOT EXISTS {DB_NAME}")
        cur.execute(f"USE {DB_NAME}")
        print("Database selected.")

        cur.execute("""
            CREATE TABLE IF NOT EXISTS crops (
                crop_id INT AUTO_INCREMENT PRIMARY KEY,
                crop_name VARCHAR(50) NOT NULL UNIQUE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS mandis (
                mandi_id INT PRIMARY KEY,
                mandi_name VARCHAR(100) NOT NULL UNIQUE,
                latitude DECIMAL(10,7),
                longitude DECIMAL(10,7),
                location VARCHAR(150),
                coordinate_status VARCHAR(100),
                capacity_tonnes DECIMAL(10,2) NOT NULL,
                capacity_source VARCHAR(50) NOT NULL
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS harvest_inputs (
                harvest_id INT AUTO_INCREMENT PRIMARY KEY,
                crop_id INT NOT NULL,
                mandi_id INT NOT NULL,
                quantity_tonnes DECIMAL(10,2) NOT NULL,
                harvest_date DATE NOT NULL,
                is_demo BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (crop_id) REFERENCES crops(crop_id),
                FOREIGN KEY (mandi_id) REFERENCES mandis(mandi_id)
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS mandi_arrivals (
                arrival_id INT AUTO_INCREMENT PRIMARY KEY,
                mandi_id INT NOT NULL,
                crop_id INT NOT NULL,
                arrival_date DATE NOT NULL,
                arrival_quantity DECIMAL(10,2) NOT NULL,
                is_demo BOOLEAN NOT NULL DEFAULT FALSE,
                FOREIGN KEY (mandi_id) REFERENCES mandis(mandi_id),
                FOREIGN KEY (crop_id) REFERENCES crops(crop_id),
                UNIQUE KEY uq_arrival (mandi_id, crop_id, arrival_date)
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS weather_data (
                weather_id INT AUTO_INCREMENT PRIMARY KEY,
                mandi_id INT NOT NULL,
                forecast_date DATE NOT NULL,
                temperature DECIMAL(5,2),
                rainfall DECIMAL(6,2),
                weather_condition VARCHAR(50),
                is_demo BOOLEAN NOT NULL DEFAULT FALSE,
                FOREIGN KEY (mandi_id) REFERENCES mandis(mandi_id),
                UNIQUE KEY uq_weather (mandi_id, forecast_date)
            )
        """)
        print("All five tables ready.")

        cur.execute("""
            INSERT INTO crops (crop_name) VALUES (%s)
            ON DUPLICATE KEY UPDATE crop_name = VALUES(crop_name)
        """, ("Tomato",))

        # Validate that capacity values exist for all 12 mandis.

        if set(MANDI_CAPACITIES.keys()) != {mandi[0] for mandi in MANDIS}:
            raise ValueError("Capacity data must be provided for all 12 mandis.")

        # Prepare mandi records with capacity and source.

        mandi_data = [
            (
                *mandi,
                MANDI_CAPACITIES[mandi[0]][0],
                MANDI_CAPACITIES[mandi[0]][1]
            )
            for mandi in MANDIS
        ]

        # Insert all mandi records together.

        cur.executemany("""
            INSERT INTO mandis (
                mandi_id,
                mandi_name,
                latitude,
                longitude,
                location,
                coordinate_status,
                capacity_tonnes,
                capacity_source
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)

            ON DUPLICATE KEY UPDATE
                mandi_name = VALUES(mandi_name),
                latitude = VALUES(latitude),
                longitude = VALUES(longitude),
                location = VALUES(location),
                coordinate_status = VALUES(coordinate_status),
                capacity_tonnes = VALUES(capacity_tonnes),
                capacity_source = VALUES(capacity_source)
        """, mandi_data)

        conn.commit()

        cur.execute("SELECT COUNT(*) FROM crops")
        crops = cur.fetchone()[0]

        cur.execute("SELECT COUNT(*) FROM mandis")
        mandis = cur.fetchone()[0]

        print("\nDATABASE SETUP COMPLETED!")
        print("Crops:", crops)
        print("Mandis:", mandis)

    except Error as e:
        print("Setup failed:", e)
        if conn:
            conn.rollback()
    except ValueError as e:
        print("Setup failed:", e)
        if conn:
            conn.rollback()
    finally:
        if cur:
            cur.close()
        if conn and conn.is_connected():
            conn.close()


if __name__ == "__main__":
    setup_database(reset="--reset" in sys.argv)