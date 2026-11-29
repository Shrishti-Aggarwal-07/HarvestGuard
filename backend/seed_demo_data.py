
from datetime import date, timedelta

from database import (
    get_crop_by_name,
    add_mandi_arrival,
    add_weather,
    save_harvest,
    clear_demo_data,
)

# Demo utilisation percentages - NOT real market data
UTILISATION = {
    1: 0.50, 2: 0.45, 3: 0.60, 4: 0.40,
    5: 0.40, 6: 0.35, 7: 0.45, 8: 0.35,
    9: 0.30, 10: 0.40, 11: 0.30, 12: 0.35
}

WOBBLE = [0.97, 1.03, 1.00, 0.98, 1.02, 1.01, 0.99]

# Mandi IDs used in the project
MANDI_IDS = list(UTILISATION.keys())


def seed():
    crop = get_crop_by_name("Tomato")

    if not crop:
        print("Tomato not found. Run setup_database.py first.")
        return

    crop_id = crop["crop_id"]
    today = date.today()

    # Remove previously inserted demo records before reseeding
    clear_demo_data()

    # Fetch capacities already stored in the mandis table
    from database import get_all_mandis
    mandis = get_all_mandis()

    capacities = {
        mandi["mandi_id"]: mandi["capacity_tonnes"]
        for mandi in mandis
    }

    # Check that every mandi has a valid capacity
    for mandi_id in MANDI_IDS:
        if mandi_id not in capacities or not capacities[mandi_id]:
            raise ValueError(
                f"Capacity missing for mandi ID {mandi_id}. "
                "Check setup_database.py."
            )

    # 14 days of demo arrivals
    for mandi_id in MANDI_IDS:
        capacity = float(capacities[mandi_id])
        base = capacity * UTILISATION[mandi_id]

        for i in range(14):
            arrival_date = today - timedelta(days=13 - i)
            quantity = base * WOBBLE[i % 7]

            # Increasing arrivals at Nashik APMC during the last 7 days
            if mandi_id == 1 and i >= 7:
                quantity *= 1 + 0.12 * (i - 6)

            add_mandi_arrival(
                mandi_id,
                crop_id,
                arrival_date,
                round(quantity, 2),
                is_demo=True
            )

    # 8 days of demo weather data
    for mandi_id in MANDI_IDS:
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

            add_weather(
                mandi_id,
                forecast_date,
                temperature,
                rainfall,
                condition,
                is_demo=True
            )

    # Demo harvest: 1,500 tonnes of tomatoes at Nashik APMC in 6 days
    save_harvest(
        crop_id,
        1,
        1500,
        today + timedelta(days=6),
        is_demo=True
    )

    print("Demo data seeded successfully:")
    print("- Arrivals: 14 days for all 12 mandis")
    print("- Weather: 8 days for all 12 mandis")
    print("- Harvest: 1,500 tonnes at Nashik APMC in 6 days")
    print("- All inserted records are flagged as demo data.")


if __name__ == "__main__":
    seed()
