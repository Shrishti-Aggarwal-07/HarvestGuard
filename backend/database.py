from datetime import date, timedelta
from decimal import Decimal
import mysql.connector
from mysql.connector import Error
from config import DB_CONFIG, DB_NAME


def get_connection():
    return mysql.connector.connect(database=DB_NAME, **DB_CONFIG)


def _clean(value):
    """Convert Decimal/date to JSON-friendly types so Flask can return them."""
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: _clean(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_clean(v) for v in value]
    return value


def _query(sql, params=(), one=False):
    conn = get_connection()
    cur = conn.cursor(dictionary=True)
    try:
        cur.execute(sql, params)
        rows = _clean(cur.fetchall())
        if one:
            return rows[0] if rows else None
        return rows
    finally:
        cur.close()
        conn.close()


def _execute(sql, params=()):
    conn = get_connection()
    cur = conn.cursor()
    try:
        cur.execute(sql, params)
        conn.commit()
        return cur.lastrowid
    except Error:
        conn.rollback()
        raise
    finally:
        cur.close()
        conn.close()


# ---------- Mandis & crops ----------
def get_all_mandis():
    return _query("SELECT * FROM mandis ORDER BY mandi_id")


def get_mandi_by_id(mandi_id):
    return _query("SELECT * FROM mandis WHERE mandi_id = %s", (mandi_id,), one=True)


def get_crop_by_name(crop_name):
    return _query("SELECT * FROM crops WHERE crop_name = %s", (crop_name,), one=True)


def set_mandi_capacity(mandi_id, capacity_tonnes, source):
    """source examples: 'demo', 'official'"""
    return _execute(
        "UPDATE mandis SET capacity_tonnes = %s, capacity_source = %s WHERE mandi_id = %s",
        (capacity_tonnes, source, mandi_id),
    )


# ---------- Harvest ----------
def save_harvest(crop_id, mandi_id, quantity, harvest_date, is_demo=False):
    return _execute(
        """INSERT INTO harvest_inputs
           (crop_id, mandi_id, quantity_tonnes, harvest_date, is_demo)
           VALUES (%s, %s, %s, %s, %s)""",
        (crop_id, mandi_id, quantity, harvest_date, is_demo),
    )


def get_harvest_inputs():
    return _query("""
        SELECT h.harvest_id, c.crop_name, m.mandi_name, h.mandi_id,
               h.quantity_tonnes, h.harvest_date, h.is_demo
        FROM harvest_inputs h
        JOIN crops c ON h.crop_id = c.crop_id
        JOIN mandis m ON h.mandi_id = m.mandi_id
        ORDER BY harvest_date DESC, harvest_id DESC LIMIT 1
    """)


def get_latest_harvest(crop_id, mandi_id):
    return _query("""
        SELECT * FROM harvest_inputs
        WHERE crop_id = %s AND mandi_id = %s
        ORDER BY harvest_id DESC LIMIT 1
    """, (crop_id, mandi_id), one=True)


# ---------- Arrivals ----------
def add_mandi_arrival(mandi_id, crop_id, arrival_date, arrival_quantity, is_demo=False):
    """Inserts, or updates if that mandi/crop/date already exists."""
    return _execute("""
        INSERT INTO mandi_arrivals
            (mandi_id, crop_id, arrival_date, arrival_quantity, is_demo)
        VALUES (%s, %s, %s, %s, %s)
        ON DUPLICATE KEY UPDATE
            arrival_quantity = VALUES(arrival_quantity),
            is_demo = VALUES(is_demo)
    """, (mandi_id, crop_id, arrival_date, arrival_quantity, is_demo))


def get_mandi_arrivals(mandi_id, crop_id, days=14):
    since = date.today() - timedelta(days=days)
    return _query("""
        SELECT arrival_date, arrival_quantity, is_demo
        FROM mandi_arrivals
        WHERE mandi_id = %s AND crop_id = %s AND arrival_date >= %s
        ORDER BY arrival_date
    """, (mandi_id, crop_id, since))


def get_avg_recent_arrivals(mandi_id, crop_id, days=7):
    since = date.today() - timedelta(days=days)
    row = _query("""
        SELECT AVG(arrival_quantity) AS avg_arrival
        FROM mandi_arrivals
        WHERE mandi_id = %s AND crop_id = %s AND arrival_date >= %s
    """, (mandi_id, crop_id, since), one=True)
    return row["avg_arrival"] if row else None


def get_latest_arrivals_all_mandis(crop_id):
    """One row per mandi: location, capacity and latest arrival.
    Used for the map and for 'redirect to another mandi' logic."""
    return _query("""
        SELECT
            m.mandi_id,
            m.mandi_name,
            m.latitude,
            m.longitude,
            m.location,
            m.capacity_tonnes,
            m.capacity_source,
            a.arrival_date,
            a.arrival_quantity AS latest_arrival,
            a.is_demo AS latest_arrival_is_demo
        FROM mandis m

        LEFT JOIN (
            SELECT
                mandi_id,
                MAX(arrival_date) AS latest_date
            FROM mandi_arrivals
            WHERE crop_id = %s
            GROUP BY mandi_id
        ) latest
            ON latest.mandi_id = m.mandi_id

        LEFT JOIN mandi_arrivals a
            ON a.mandi_id = latest.mandi_id
            AND a.crop_id = %s
            AND a.arrival_date = latest.latest_date

        ORDER BY m.mandi_id
    """, (crop_id, crop_id))


# ---------- Weather ----------
def add_weather(mandi_id, forecast_date, temperature, rainfall, weather_condition, is_demo=False):
    """Inserts, or updates if that mandi/date already exists. Rainfall in mm."""
    return _execute("""
        INSERT INTO weather_data
            (mandi_id, forecast_date, temperature, rainfall, weather_condition, is_demo)
        VALUES (%s, %s, %s, %s, %s, %s)
        ON DUPLICATE KEY UPDATE
            temperature = VALUES(temperature),
            rainfall = VALUES(rainfall),
            weather_condition = VALUES(weather_condition),
            is_demo = VALUES(is_demo)
    """, (mandi_id, forecast_date, temperature, rainfall, weather_condition, is_demo))


def get_weather(mandi_id, from_date=None):
    from_date = from_date or date.today()
    return _query("""
        SELECT forecast_date, temperature, rainfall, weather_condition, is_demo
        FROM weather_data
        WHERE mandi_id = %s AND forecast_date >= %s
        ORDER BY forecast_date
    """, (mandi_id, from_date))


# ---------- Demo data cleanup ----------
def clear_demo_data():
    """Deletes ONLY rows flagged is_demo. Real data is untouched."""
    for table in ("harvest_inputs", "mandi_arrivals", "weather_data"):
        _execute(f"DELETE FROM {table} WHERE is_demo = TRUE")


if __name__ == "__main__":
    for m in get_all_mandis():
        print(m["mandi_id"], m["mandi_name"])
    print(get_crop_by_name("Tomato"))