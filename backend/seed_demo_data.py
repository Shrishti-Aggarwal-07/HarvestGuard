from datetime import date, timedelta

from database import get_connection

UTILISATION = {
    1: 0.50, 2: 0.45, 3: 0.60, 4: 0.40,
    5: 0.40, 6: 0.35, 7: 0.45, 8: 0.35,
    9: 0.30, 10: 0.40, 11: 0.30, 12: 0.35
}

WOBBLE = [0.97, 1.03, 1.00, 0.98, 1.02, 1.01, 0.99]

def seed():
    conn = None
    cur = None

    try:
        conn = get_connection()
        cur = conn.cursor(dictionary=True)

        print("Connected to database.")

        # Get Tomato crop ID
        cur.execute(
            "SELECT crop_id FROM crops WHERE crop_name = %s",
            ("Tomato",)
        )
        crop = cur.fetchone()

        if not crop:
            raise ValueError("Tomato not found. Run setup_database.py first.")

        crop_id = crop["crop_id"]

        # Get mandi capacities
        cur.execute(
            "SELECT mandi_id, capacity_tonnes FROM mandis"
        )
        mandis = cur.fetchall()

        capacities = {
            row["mandi_id"]: float(row["capacity_tonnes"])
            for row in mandis
        }

        if set(capacities) != set(UTILISATION):
            raise ValueError("Expected capacities for all 12 mandis.")

        today = date.today()

        # Clear only previously inserted demo records
        print("Clearing old demo records...")

        cur.execute("DELETE FROM harvest_inputs WHERE is_demo = TRUE")
        cur.execute("DELETE FROM mandi_arrivals WHERE is_demo = TRUE")
        cur.execute("DELETE FROM weather_data WHERE is_demo = TRUE")

        # Prepare 168 arrival records
        arrivals = []

        for mandi_id in UTILISATION:
            base = capacities[mandi_id] * UTILISATION[mandi_id]

            for i in range(14):
                arrival_date = today - timedelta(days=13 - i)
                quantity = base * WOBBLE[i % 7]

                if mandi_id == 1 and i >= 7:
                    quantity *= 1 + 0.12 * (i - 6)

                arrivals.append((
                    mandi_id,
                    crop_id,
                    arrival_date,
                    round(quantity, 2),
                    True
                ))

        cur.executemany("""
            INSERT INTO mandi_arrivals
            (mandi_id, crop_id, arrival_date, arrival_quantity, is_demo)
            VALUES (%s, %s, %s, %s, %s)
            ON DUPLICATE KEY UPDATE
            arrival_quantity = VALUES(arrival_quantity),
            is_demo = VALUES(is_demo)
        """, arrivals)

        print("Inserted 168 arrival records.")

        # Prepare 96 weather records
        weather = []

        for mandi_id in UTILISATION:
            for offset in range(8):
                forecast_date = today + timedelta(days=offset)

                if offset < 4:
                    temperature = 29
                    rainfall = 2
                    condition = "Light clouds"
                else:
                    temperature = 24
                    rainfall = 70
                    condition = "Heavy rain"

                weather.append((
                    mandi_id,
                    forecast_date,
                    temperature,
                    rainfall,
                    condition,
                    True
                ))

        cur.executemany("""
            INSERT INTO weather_data
            (mandi_id, forecast_date, temperature, rainfall,
             weather_condition, is_demo)
            VALUES (%s, %s, %s, %s, %s, %s)
            ON DUPLICATE KEY UPDATE
            temperature = VALUES(temperature),
            rainfall = VALUES(rainfall),
            weather_condition = VALUES(weather_condition),
            is_demo = VALUES(is_demo)
        """, weather)

        print("Inserted 96 weather records.")

        # Insert demo harvest
        cur.execute("""
            INSERT INTO harvest_inputs
            (crop_id, mandi_id, quantity_tonnes, harvest_date, is_demo)
            VALUES (%s, %s, %s, %s, %s)
        """, (
            crop_id,
            1,
            1500,
            today + timedelta(days=6),
            True
        ))

        conn.commit()

        print("\nDEMO DATA SEEDED SUCCESSFULLY!")
        print("Arrivals: 168")
        print("Weather: 96")
        print("Harvest: 1")
        print("All records are flagged as demo data.")

    except Exception as e:
        if conn:
            conn.rollback()
        print("Seeding failed:", e)

    finally:
        if cur:
            cur.close()
        if conn and conn.is_connected():
            conn.close()


if __name__ == "__main__":
    seed()