from what_if import simulate_redirection

result = simulate_redirection(
    expected_harvest=1000,
    current_arrivals=8000,
    mandi_capacity=10000,
    weather="heavy rain",
    redirect_percentage=20
)

print("HARVESTGUARD WHAT-IF SIMULATOR")
print("-----------------------------")

print("Redirected Percentage:", result["redirect_percentage"], "%")
print("Redirected Quantity:", result["redirected_quantity"], "tonnes")
print("Remaining Harvest:", result["remaining_harvest"], "tonnes")

print("\nOriginal Risk:")
print("Score:", result["original_risk"]["risk_score"])
print("Level:", result["original_risk"]["risk_level"])

print("\nUpdated Risk:")
print("Score:", result["updated_risk"]["risk_score"])
print("Level:", result["updated_risk"]["risk_level"])

print("\nRisk Score Reduction:", result["risk_score_reduction"])