from database import (
    get_connection, get_all_mandis, get_mandi_by_id, get_crop_by_name,
    get_mandi_arrivals, get_avg_recent_arrivals, get_latest_arrivals_all_mandis,
    get_weather, get_harvest_inputs,
)


def check(name, ok, detail=""):
    print("PASSED" if ok else "FAILED", "-", name, detail)


def run_tests():
    print("\n===== HARVESTGUARD DATABASE TESTS =====\n")
    try:
        conn = get_connection()
        check("1. Connection", conn.is_connected())
        conn.close()
    except Exception as e:
        print("FAILED - 1. Connection:", e)
        return

    try:
        mandis = get_all_mandis()
        check("2. Twelve mandis", len(mandis) == 12, f"(found {len(mandis)})")
        check("3. Mandi lookup", get_mandi_by_id(1)["mandi_name"] == "Nashik APMC")

        crop = get_crop_by_name("Tomato")
        check("4. Tomato crop", crop is not None)
        cid = crop["crop_id"]

        check("5. Demo capacities set",
              all(m["capacity_tonnes"] is not None for m in mandis))

        arr = get_mandi_arrivals(1, cid)
        check("6. Arrivals for Nashik", len(arr) >= 14, f"({len(arr)} rows)")
        check("   Arrivals are increasing",
              len(arr) >= 2 and arr[-1]["arrival_quantity"] > arr[0]["arrival_quantity"])
        check("7. Average recent arrivals", get_avg_recent_arrivals(1, cid) is not None)

        check("8. Latest arrivals, all mandis",
              len(get_latest_arrivals_all_mandis(cid)) == 12)
        check("9. Weather forecast", len(get_weather(1)) > 0)

        harvests = get_harvest_inputs()
        check("10. Harvest saved",
              any(h["quantity_tonnes"] == 1500 for h in harvests))
    except Exception as e:
        print("TEST ERROR:", e)

    print("\nIf any test FAILED, run seed_demo_data.py first, then retry.")


if __name__ == "__main__":
    run_tests()