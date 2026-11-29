(function () {
    "use strict";

    const API_BASE = window.HARVESTGUARD_API_BASE || "http://127.0.0.1:5000/api";
    const nashik = [19.9975, 73.7898];
    const mapElement = document.getElementById("map");
    const cardsContainer = document.getElementById("market-cards");
    const searchInput = document.getElementById("mandi-search");
    const statusElement = document.getElementById("map-load-status");

    if (!mapElement || !cardsContainer || !searchInput) {
        console.error("HarvestGuard map: required page elements were not found.");
        return;
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, (character) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[character]));
    }

    function formatTonnes(value) {
        if (value === null || value === undefined || value === "") {
            return "Not available";
        }
        const number = Number(value);
        return Number.isFinite(number) ? `${number.toLocaleString(undefined, { maximumFractionDigits: 2 })} tonnes` : "Not available";
    }

    function formatDate(value) {
        if (!value) return "Date unavailable";
        const parsed = new Date(`${value}T00:00:00`);
        return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleDateString();
    }

    function humanizeSource(value) {
        if (!value) return "Source not specified";
        return String(value).replace(/_/g, " ");
    }

    function calculateDistance(lat1, lon1, lat2, lon2) {
        const radiusKm = 6371;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) ** 2
            + Math.cos(lat1 * Math.PI / 180)
            * Math.cos(lat2 * Math.PI / 180)
            * Math.sin(dLon / 2) ** 2;
        return radiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    const map = L.map("map").setView(nashik, 9);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors"
    }).addTo(map);

    const mandiMarkers = new Map();
    let allMandis = [];

    function setStatus(message, isError = false) {
        if (!statusElement) return;
        statusElement.textContent = message;
        statusElement.classList.toggle("is-error", isError);
        statusElement.hidden = !message;
    }

    function renderMandi(mandi, bounds) {
        const name = mandi.mandi_name || `Mandi ${mandi.mandi_id}`;
        const location = mandi.location || "Location not available";
        const hasCoordinates = mandi.latitude != null && mandi.longitude != null;
        const distance = hasCoordinates
            ? calculateDistance(nashik[0], nashik[1], Number(mandi.latitude), Number(mandi.longitude))
            : null;
        const distanceText = distance === null ? "Not available" : `${distance.toFixed(1)} km`;
        const arrivalTag = mandi.latest_arrival_is_demo ? " · demo data" : "";
        const latestArrival = mandi.latest_arrival == null
            ? "No arrival record"
            : `${formatTonnes(mandi.latest_arrival)} (${formatDate(mandi.arrival_date)}${arrivalTag})`;
        const capacity = formatTonnes(mandi.capacity_tonnes);
        const capacitySource = humanizeSource(mandi.capacity_source);
        const markerId = String(mandi.mandi_id);

        const card = document.createElement("article");
        card.className = "market-card";
        card.dataset.mandiId = markerId;
        card.dataset.mandiName = name.toLowerCase();
        card.innerHTML = `
            <h3>${escapeHtml(name)}</h3>
            <p><b>Location:</b> ${escapeHtml(location)}</p>
            <p><b>Distance from Nashik:</b> ${escapeHtml(distanceText)}</p>
            <p><b>Latest Tomato arrival:</b> ${escapeHtml(latestArrival)}</p>
            <p><b>Capacity:</b> ${escapeHtml(capacity)} / day</p>
            <p><b>Capacity source:</b> ${escapeHtml(capacitySource)}</p>
            <button type="button" ${hasCoordinates ? "" : "disabled"}>View on Map</button>
        `;

        if (hasCoordinates) {
            const position = [Number(mandi.latitude), Number(mandi.longitude)];
            bounds.push(position);

            const mandiIcon = L.divIcon({
                className: "hg-mandi-marker",
                html: '<div style="width:40px;height:40px;background:#126B3A;border:3px solid white;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:21px;box-shadow:0 4px 12px rgba(0,0,0,0.25);cursor:pointer;">🌾</div>',
                iconSize: [40, 40],
                iconAnchor: [20, 20],
                popupAnchor: [0, -20]
            });

            const marker = L.marker(position, { icon: mandiIcon }).addTo(map);

            mandiMarkers.set(markerId, marker);
            marker.bindPopup(`
                <h3>${escapeHtml(name)}</h3>
                <p><b>Location:</b> ${escapeHtml(location)}</p>
                <p><b>Distance from Nashik:</b> ${escapeHtml(distanceText)}</p>
                <p><b>Latest Tomato arrival:</b> ${escapeHtml(latestArrival)}</p>
                <p><b>Capacity:</b> ${escapeHtml(capacity)} / day</p>
                <p><b>Capacity source:</b> ${escapeHtml(capacitySource)}</p>
            `);

            card.querySelector("button").addEventListener("click", () => {
                map.setView(position, 13);
                marker.openPopup();
            });
        }

        cardsContainer.appendChild(card);
    }

    function applySearch() {
        const query = searchInput.value.toLowerCase().trim();
        const cards = cardsContainer.querySelectorAll(".market-card");
        const matchingBounds = [];

        cards.forEach((card) => {
            const matches = card.dataset.mandiName.includes(query);
            card.hidden = !matches;
            const marker = mandiMarkers.get(card.dataset.mandiId);
            if (!marker) return;

            if (matches) {
                marker.addTo(map);
                matchingBounds.push(marker.getLatLng());
            } else {
                map.removeLayer(marker);
            }
        });

        if (matchingBounds.length === 1) {
            map.setView(matchingBounds[0], 11);
        } else if (matchingBounds.length > 1) {
            map.fitBounds(matchingBounds, { padding: [40, 40], maxZoom: 10 });
        } else if (!query) {
            const allBounds = Array.from(mandiMarkers.values()).map((marker) => marker.getLatLng());
            mandiMarkers.forEach((marker) => marker.addTo(map));
            if (allBounds.length) map.fitBounds(allBounds, { padding: [40, 40], maxZoom: 10 });
        } else {
            map.setView(nashik, 8);
        }
    }

    function updateStats(mandis) {
        const setText = (id, text) => {
            const el = document.getElementById(id);
            if (el) el.textContent = text;
        };
        const fmt = (n) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });

        let totalArrivals = 0;
        let totalCapacity = 0;
        let highLoad = 0;

        mandis.forEach((m) => {
            const capacity = Number(m.capacity_tonnes);
            const arrival = m.latest_arrival == null ? 0 : Number(m.latest_arrival);
            if (Number.isFinite(arrival)) totalArrivals += arrival;
            if (Number.isFinite(capacity)) totalCapacity += capacity;
            if (Number.isFinite(capacity) && capacity > 0 && arrival / capacity >= 0.8) highLoad += 1;
        });

        setText("stat-total-mandis", String(mandis.length));
        setText("stat-total-arrivals", `${fmt(totalArrivals)} t`);
        setText("stat-total-arrivals-note", "Latest stored Tomato arrivals");
        setText("stat-available-capacity", `${fmt(Math.max(totalCapacity - totalArrivals, 0))} t`);
        setText("stat-available-capacity-note", "Total daily capacity minus latest arrivals");
        setText("stat-high-load", String(highLoad));
    }

    async function loadMandis() {
        setStatus("Loading mandi information from the HarvestGuard database...");
        try {
            const response = await fetch(`${API_BASE}/mandis`);
            let data;
            try {
                data = await response.json();
            } catch (error) {
                throw new Error("The backend returned an invalid JSON response.");
            }
            if (!response.ok) {
                throw new Error(data.error || `Backend error (${response.status}).`);
            }
            if (!Array.isArray(data.mandis)) {
                throw new Error("The /api/mandis response does not contain a mandis array.");
            }

            allMandis = data.mandis;
            updateStats(allMandis);
            cardsContainer.replaceChildren();
            const bounds = [];
            allMandis.forEach((mandi) => renderMandi(mandi, bounds));

            if (bounds.length) {
                map.invalidateSize();
                map.fitBounds(bounds, { padding: [40, 40], maxZoom: 10 });
            }

            setStatus(`Loaded ${allMandis.length} mandi records from the backend. Arrival figures are the latest stored Tomato arrivals; capacity figures use the database values and sources.`);
            console.info("HarvestGuard: database mandi data loaded.");
        } catch (error) {
            console.error("HarvestGuard mandi API error:", error);
            setStatus(`${error.message} Check that Flask and MySQL are running and that js/api-config.js points to the backend machine.`, true);
            cardsContainer.innerHTML = "<p class=\"market-load-error\">Mandi information could not be loaded.</p>";
        }
    }

    searchInput.addEventListener("input", applySearch);
    window.addEventListener("harvestguard:themechange", () => {
        window.setTimeout(() => map.invalidateSize(), 100);
    });

    loadMandis();
})();
