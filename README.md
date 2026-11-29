# HarvestGuard – Combined Backend, Mandi Map and What-If Simulator

This integration package uses Member 1 + Member 2's backend/database as the base and connects Member 4's mandi map and Member 5's two-mandi What-If simulator.

The package includes the dashboard (`dashboard.html`), the mandi map and the What-If simulator. All three read data from the Flask backend.


## Live Demo

**HarvestGuard is deployed and publicly accessible.**

- [Open Project](https://harvestguard-project.onrender.com/)
- [Dashboard](https://harvestguard-project.onrender.com/dashboard.html)
- [Mandi Monitoring Map](https://harvestguard-project.onrender.com/map.html)
- [What-If Simulator](https://harvestguard-project.onrender.com/simulator.html)
- [Backend API](https://harvestguard-backend-yoe1.onrender.com/api/mandis)

## What was changed

### Backend (kept as the foundation)

- Preserved the database schema, seed records, mandi capacities, arrivals, weather data, risk weights, risk thresholds and risk calculation formula.
- Added the `Light clouds` weather-label alias so it uses the existing `cloudy` risk adjustment. No risk score weights or formulas were changed.
- Connected the existing `get_latest_arrivals_all_mandis()` database helper to `GET /api/mandis`. The response includes the database mandi details, capacity fields, latest Tomato arrival and arrival date.
- Enabled Flask-CORS and configured Flask to listen on `0.0.0.0:5000` for development across devices on the same trusted network.
- Did not change the `/api/calculate-risk` or `/api/what-if` calculation logic.

### Member 4 – Mandi map

- Replaced the local `mandis.json` fetch with `GET /api/mandis`.
- Displays mandi name, location, distance from Nashik, latest Tomato arrival, capacity and capacity source from the backend.
- Kept Leaflet, OpenStreetMap tiles, markers, search and map navigation.

### Member 5 – What-If simulator

- Replaced the single-mandi selection with source and destination mandi selectors populated by `GET /api/mandis`.
- Removed manually selected weather and hardcoded mandi capacity/arrival data. The backend supplies those inputs for risk calculation.
- Sends the request shape expected by the current two-mandi backend: `source_mandi_id`, `destination_mandi_id`, `crop_name`, `expected_harvest`, `destination_expected_harvest`, and `redirect_percentage`.
- Displays before/after risk for both mandis and the redirected / remaining quantities.
- The simulator remains read-only; it does not modify database records.

## Folder structure

```text
HarvestGuard_Combined/
├── backend/
│   ├── app.py
│   ├── database.py
│   ├── config.py
│   ├── config.example.py
│   ├── risk_calculation.py
│   ├── what_if.py
│   ├── setup_database.py
│   ├── seed_demo_data.py
│   ├── requirements.txt
│   └── test_*.py
└── frontend/
    ├── map.html
    ├── simulator.html
    ├── css/
    │   ├── map.css
    │   └── simulator.css
    └── js/
        ├── api-config.js
        ├── map.js
        ├── simulator.js
        └── theme.js
```

## Setup instructions

### 1. Configure MySQL

Copy `backend/config.example.py` to `backend/config.py` (config.py is not shipped and is git-ignored), then replace `YOUR_MYSQL_PASSWORD` with the MySQL password for the machine running the database. Never share your real `config.py`.

### 2. Install backend dependencies

Open a terminal in the `backend` folder:

```bash
python -m venv .venv
```

Activate the environment, then run:

```bash
pip install -r requirements.txt
```

### 3. Prepare the database

If the database and tables already exist, do **not** reset them. Run the demo seed script only if you need the sample arrivals/weather/harvest records:

```bash
python seed_demo_data.py
```

If this is the first setup only, run:

```bash
python setup_database.py
python seed_demo_data.py
```

Do not use `--reset` unless you deliberately want to drop and recreate the database.

### 4. Start Flask

From the `backend` folder:

```bash
python app.py
```

Flask listens on port `5000`. The backend laptop's firewall must permit inbound connections on that port for other devices on the same LAN.

### 5. Set the backend address for the frontend

Open `frontend/js/api-config.js`:

```javascript
window.HARVESTGUARD_API_BASE = "http://127.0.0.1:5000/api";
```

- When the browser and Flask run on the same computer, keep `127.0.0.1`.
- When the browser is on another laptop, replace `127.0.0.1` with the backend laptop's private IPv4 address, for example `http://192.168.1.10:5000/api`.

Only change this one file; both the map and simulator use it.

### 6. Serve the frontend

From the `frontend` folder, run:

```bash
python -m http.server 5500
```

Open:

- Mandi map: `http://localhost:5500/map.html`
- What-If simulator: `http://localhost:5500/simulator.html`

The frontend needs internet access for Leaflet/OpenStreetMap tile resources.

## API contracts used by the updated pages

### `GET /api/mandis`

Returns `{ "mandis": [...] }`. Each row includes `mandi_id`, `mandi_name`, coordinates, location, `capacity_tonnes`, `capacity_source`, `arrival_date`, `latest_arrival` (the latest stored Tomato arrival; may be null), and `latest_arrival_is_demo` (to identify seeded demo arrivals).

### `POST /api/what-if`

Example request:

```json
{
  "source_mandi_id": 1,
  "destination_mandi_id": 2,
  "crop_name": "Tomato",
  "expected_harvest": 80,
  "destination_expected_harvest": 0,
  "redirect_percentage": 20
}
```

All quantity values are in tonnes. The API's existing response contains `redirected_quantity_tonnes`, `source.risk_before`, `source.risk_after`, `destination.risk_before`, `destination.risk_after`, and `database_modified`.

## Before every demo

Demo data is dated relative to the day it is seeded. Risk needs arrivals from the last 7 days and a forecast from today onwards, so run this on the day of the demo (it only replaces rows flagged `is_demo`):

```bash
python seed_demo_data.py
```

## Important limitations retained from the supplied backend

- The risk formula is unchanged. It adds the expected harvest quantity to the recent average arrivals and compares that result with mandi capacity. This package does not reinterpret or revise that calculation.
- The current backend uses the earliest available forecast from today onwards; it does not select weather by a harvest date. This was deliberately left unchanged under the instruction not to alter backend logic.
- The `/api/mandis` map display shows the latest stored arrival for each mandi, while risk calculation uses the average of recent arrivals over the previous seven days. These are different values and are labelled accordingly.
- The mandi capacity values and demo records are exactly the supplied database data. Values marked as estimates should not be presented as verified official capacities.
- The `GET /api/weather` and `POST /api/harvest` routes were not added because the map and simulator do not need them, and the backend logic was to be kept to a minimum.

## Quick verification checklist

1. `http://127.0.0.1:5000/` returns the backend-running message.
2. `http://127.0.0.1:5000/api/mandis` returns 12 database mandi records.
3. The map displays the same database mandi records and market fields.
4. The simulator loads two mandi selectors from the API.
5. A simulation displays before/after risk for both mandis.
6. The API response contains `"database_modified": false`.


## Data Disclaimer

HarvestGuard currently uses demonstration data for mandi arrivals, weather conditions and harvest inputs. These records are intended to demonstrate the system's functionality and do not represent verified live market data.