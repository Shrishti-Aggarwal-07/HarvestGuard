from risk_calculation import calculate_risk

result = calculate_risk(
    expected_harvest=1000,
    current_arrivals=8000,
    mandi_capacity=10000,
    weather="heavy rain"
)

print("HarvestGuard Risk Assessment")
print("----------------------------")
print("Projected Load:", result["projected_load"])
print("Utilization:", result["utilization_percent"], "%")
print("Risk Score:", result["risk_score"])
print("Risk Level:", result["risk_level"])
print("Explanation:", result["explanation"])