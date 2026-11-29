def calculate_risk(
    expected_harvest,
    current_arrivals,
    mandi_capacity,
    weather
):
    """
    Calculate the projected congestion risk for a mandi.

    All quantity values must use the same unit; this project stores quantities in tonnes.
    Weather is a simplified adjustment for the initial MVP.
    """

    # Step 1: Validate the numerical inputs.
    if expected_harvest < 0:
        raise ValueError("Expected harvest cannot be negative.")

    if current_arrivals < 0:
        raise ValueError("Current arrivals cannot be negative.")

    if mandi_capacity <= 0:
        raise ValueError("Mandi capacity must be greater than zero.")

    # Step 2: Calculate projected arrivals.
    projected_load = current_arrivals + expected_harvest

    # Step 3: Calculate projected capacity utilization.
    utilization = (projected_load / mandi_capacity) * 100

    # Step 4: Assign a base score based on utilization.
    if utilization <= 60:
        base_score = 10
    elif utilization <= 80:
        base_score = 30
    elif utilization <= 100:
        base_score = 60
    elif utilization <= 120:
        base_score = 80
    else:
        base_score = 95

    # Step 5: Add a weather adjustment.
    weather_adjustments = {
        "clear": 0,
        "cloudy": 5,
        "moderate rain": 10,
        "heavy rain": 20
    }

    weather = weather.strip().lower()

    # The seeded forecast uses "Light clouds"; treat it as the existing
    # cloudy category without changing any risk weights or formulas.
    if weather == "light clouds":
        weather = "cloudy"

    if weather not in weather_adjustments:
        raise ValueError(
            "Weather must be clear, cloudy, "
            "moderate rain, or heavy rain."
        )

    weather_score = weather_adjustments[weather]

    # Step 6: Calculate the final score.
    risk_score = min(100, base_score + weather_score)

    # Step 7: Assign a risk category.
    if risk_score < 35:
        risk_level = "LOW"
    elif risk_score < 65:
        risk_level = "MEDIUM"
    else:
        risk_level = "HIGH"

    # Step 8: Explain the result.
    explanation = (
        f"Projected load is {projected_load:.2f} tonnes, "
        f"or {utilization:.1f}% of mandi capacity. "
        f"Weather condition: {weather}."
    )

    if utilization > 100:
        explanation += " Projected load exceeds mandi capacity."
    elif utilization >= 80:
        explanation += " The mandi may experience high congestion."
    else:
        explanation += " Projected load is within the lower utilization range."

    if weather_score > 0:
        explanation += " Weather has increased the risk score."

    # Step 9: Return the result.
    return {
        "projected_load": round(projected_load, 2),
        "utilization_percent": round(utilization, 2),
        "risk_score": risk_score,
        "risk_level": risk_level,
        "explanation": explanation
    }