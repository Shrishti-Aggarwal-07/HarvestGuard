from datetime import date
from math import isfinite

from flask import Flask, request, jsonify
from flask_cors import CORS
from mysql.connector import Error

from database import (
    get_latest_arrivals_all_mandis,
    get_mandi_by_id,
    get_crop_by_name,
    get_avg_recent_arrivals,
    get_latest_harvest,
    get_weather,
)

from risk_calculation import calculate_risk


app = Flask(__name__)
CORS(app)


def get_number(value, field_name):
    """Convert input into a finite number."""
    try:
        number = float(value)
    except (ValueError, TypeError):
        raise ValueError(f"{field_name} must be a valid number.")

    if not isfinite(number):
        raise ValueError(f"{field_name} must be a finite number.")

    return number


def get_risk_inputs(mandi_id, crop_name, expected_harvest=None):
    """Retrieve the data required to calculate risk for one mandi."""

    mandi = get_mandi_by_id(mandi_id)

    if not mandi:
        raise ValueError(f"Mandi ID {mandi_id} was not found.")

    crop = get_crop_by_name(crop_name)

    if not crop:
        raise ValueError(f"Crop '{crop_name}' was not found.")

    capacity = mandi.get("capacity_tonnes")

    if capacity is None or float(capacity) <= 0:
        raise ValueError(
            f"Capacity is missing or invalid for {mandi['mandi_name']}."
        )

    capacity = float(capacity)

    # Use the supplied expected harvest if provided.
    # Otherwise, retrieve the latest harvest record.
    if expected_harvest is None:
        harvest = get_latest_harvest(
            crop["crop_id"],
            mandi_id
        )

        if not harvest:
            raise ValueError(
                f"No harvest record exists for {mandi['mandi_name']}. "
                "Provide expected_harvest in the request or add a harvest record."
            )

        expected_harvest = harvest["quantity_tonnes"]

    expected_harvest = get_number(
        expected_harvest,
        "expected_harvest"
    )

    if expected_harvest < 0:
        raise ValueError("Expected harvest cannot be negative.")

    # Retrieve average arrivals over the previous seven days.
    arrivals = get_avg_recent_arrivals(
        mandi_id,
        crop["crop_id"],
        days=7
    )

    if arrivals is None:
        raise ValueError(
            f"No recent arrival data exists for {mandi['mandi_name']}."
        )

    arrivals = float(arrivals)

    if not isfinite(arrivals) or arrivals < 0:
        raise ValueError("Recent arrival data is invalid.")

    # Retrieve available forecasts from today onwards.
    forecasts = get_weather(mandi_id, date.today())

    if not forecasts:
        raise ValueError(
            f"No weather forecast exists for {mandi['mandi_name']}."
        )

    # Use the earliest available forecast.
    weather = forecasts[0]["weather_condition"]

    if not weather:
        raise ValueError(
            f"Weather condition is missing for {mandi['mandi_name']}."
        )

    return {
        "mandi": mandi,
        "crop": crop,
        "expected_harvest": expected_harvest,
        "current_arrivals": arrivals,
        "mandi_capacity": capacity,
        "weather": weather,
    }


@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "message": "HarvestGuard backend is running."
    }), 200


@app.route("/api/mandis", methods=["GET"])
def list_mandis():
    """Return database mandi details plus the latest Tomato arrival per mandi."""
    try:
        tomato = get_crop_by_name("Tomato")
        if not tomato:
            return jsonify({"error": "Tomato is not configured in the crops table."}), 500

        return jsonify({
            "mandis": get_latest_arrivals_all_mandis(tomato["crop_id"])
        }), 200

    except Error:
        app.logger.exception("Could not retrieve mandis.")
        return jsonify({
            "error": "Database error while retrieving mandis."
        }), 500


@app.route("/api/calculate-risk", methods=["POST"])
def calculate_risk_api():
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "error": "Request body must be a JSON object."
            }), 400

        for field in ("mandi_id", "crop_name"):
            if field not in data:
                return jsonify({
                    "error": f"Missing required field: {field}"
                }), 400

        mandi_id = data["mandi_id"]

        if (
            isinstance(mandi_id, bool)
            or not isinstance(mandi_id, int)
            or mandi_id <= 0
        ):
            return jsonify({
                "error": "mandi_id must be a positive integer."
            }), 400

        crop_name = data["crop_name"]

        if not isinstance(crop_name, str) or not crop_name.strip():
            return jsonify({
                "error": "crop_name must be a non-empty string."
            }), 400

        inputs = get_risk_inputs(
            mandi_id=mandi_id,
            crop_name=crop_name.strip(),
            expected_harvest=data.get("expected_harvest")
        )

        result = calculate_risk(
            expected_harvest=inputs["expected_harvest"],
            current_arrivals=inputs["current_arrivals"],
            mandi_capacity=inputs["mandi_capacity"],
            weather=inputs["weather"]
        )

        return jsonify({
            "mandi": inputs["mandi"]["mandi_name"],
            "crop": inputs["crop"]["crop_name"],
            "capacity_source": inputs["mandi"].get("capacity_source"),
            "inputs": {
                "expected_harvest": inputs["expected_harvest"],
                "current_arrivals": inputs["current_arrivals"],
                "mandi_capacity": inputs["mandi_capacity"],
                "weather": inputs["weather"],
            },
            "risk": result
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Error:
        app.logger.exception("Risk API database error.")
        return jsonify({
            "error": "Database error while calculating risk."
        }), 500


@app.route("/api/what-if", methods=["POST"])
def what_if_api():
    try:
        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "error": "Request body must be a JSON object."
            }), 400

        required_fields = (
            "source_mandi_id",
            "destination_mandi_id",
            "crop_name",
            "redirect_percentage"
        )

        for field in required_fields:
            if field not in data:
                return jsonify({
                    "error": f"Missing required field: {field}"
                }), 400

        source_id = data["source_mandi_id"]
        destination_id = data["destination_mandi_id"]

        for field, value in (
            ("source_mandi_id", source_id),
            ("destination_mandi_id", destination_id),
        ):
            if (
                isinstance(value, bool)
                or not isinstance(value, int)
                or value <= 0
            ):
                return jsonify({
                    "error": f"{field} must be a positive integer."
                }), 400

        if source_id == destination_id:
            return jsonify({
                "error": "Source and destination mandis must be different."
            }), 400

        percentage = get_number(
            data["redirect_percentage"],
            "redirect_percentage"
        )

        if not 0 <= percentage <= 100:
            return jsonify({
                "error": "redirect_percentage must be between 0 and 100."
            }), 400

        crop_name = data["crop_name"]

        if not isinstance(crop_name, str) or not crop_name.strip():
            return jsonify({
                "error": "crop_name must be a non-empty string."
            }), 400

        source_inputs = get_risk_inputs(
            source_id,
            crop_name.strip(),
            data.get("expected_harvest")
        )

        # Destination harvest is zero unless supplied in the request.
        destination_inputs = get_risk_inputs(
            destination_id,
            crop_name.strip(),
            data.get("destination_expected_harvest", 0)
        )

        source_before = calculate_risk(
            source_inputs["expected_harvest"],
            source_inputs["current_arrivals"],
            source_inputs["mandi_capacity"],
            source_inputs["weather"]
        )

        destination_before = calculate_risk(
            destination_inputs["expected_harvest"],
            destination_inputs["current_arrivals"],
            destination_inputs["mandi_capacity"],
            destination_inputs["weather"]
        )

        source_harvest = source_inputs["expected_harvest"]
        destination_harvest = destination_inputs["expected_harvest"]

        redirected_quantity = source_harvest * percentage / 100

        source_after_harvest = source_harvest - redirected_quantity
        destination_after_harvest = (
            destination_harvest + redirected_quantity
        )

        source_after = calculate_risk(
            source_after_harvest,
            source_inputs["current_arrivals"],
            source_inputs["mandi_capacity"],
            source_inputs["weather"]
        )

        destination_after = calculate_risk(
            destination_after_harvest,
            destination_inputs["current_arrivals"],
            destination_inputs["mandi_capacity"],
            destination_inputs["weather"]
        )

        return jsonify({
            "crop": source_inputs["crop"]["crop_name"],
            "redirect_percentage": percentage,
            "redirected_quantity_tonnes": redirected_quantity,
            "source": {
                "mandi": source_inputs["mandi"]["mandi_name"],
                "risk_before": source_before,
                "risk_after": source_after
            },
            "destination": {
                "mandi": destination_inputs["mandi"]["mandi_name"],
                "risk_before": destination_before,
                "risk_after": destination_after
            },
            "database_modified": False
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Error:
        app.logger.exception("What-If API database error.")
        return jsonify({
            "error": "Database error during What-If simulation."
        }), 500


if __name__ == "__main__":
    # 0.0.0.0 allows other devices on the same trusted LAN to reach Flask.
    app.run(host="0.0.0.0", port=5000, debug=False)
