from risk_calculation import calculate_risk


def simulate_redirection(
    expected_harvest,
    current_arrivals,
    mandi_capacity,
    weather,
    redirect_percentage
):
    """
    Compare original risk with projected risk after
    redirecting part of the expected harvest.
    """

    # Validate the redirection percentage.
    if not 0 <= redirect_percentage <= 100:
        raise ValueError(
            "Redirect percentage must be between 0 and 100."
        )

    # Calculate the original risk.
    original_result = calculate_risk(
        expected_harvest=expected_harvest,
        current_arrivals=current_arrivals,
        mandi_capacity=mandi_capacity,
        weather=weather
    )

    # Calculate the remaining harvest for the original mandi.
    remaining_harvest = expected_harvest * (
        1 - redirect_percentage / 100
    )

    # Calculate the projected risk after redirection.
    updated_result = calculate_risk(
        expected_harvest=remaining_harvest,
        current_arrivals=current_arrivals,
        mandi_capacity=mandi_capacity,
        weather=weather
    )

    # Compare the two results.
    score_difference = (
        original_result["risk_score"]
        - updated_result["risk_score"]
    )

    # Return both results.
    return {
        "redirect_percentage": redirect_percentage,
        "original_harvest": expected_harvest,
        "remaining_harvest": round(remaining_harvest, 2),
        "redirected_quantity": round(
            expected_harvest * redirect_percentage / 100, 2
        ),
        "original_risk": original_result,
        "updated_risk": updated_result,
        "risk_score_reduction": score_difference,
        "risk_reduced": score_difference > 0
    }