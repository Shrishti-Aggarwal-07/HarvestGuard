(function () {
    "use strict";

    const API_BASE = window.HARVESTGUARD_API_BASE || "http://127.0.0.1:5000/api";
    const CROP_NAME = "Tomato";
    const UNIT = "tonnes";
    const $ = (id) => document.getElementById(id);
    const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[character]));
    const formatNumber = (value, digits = 2) => {
        const number = Number(value);
        return Number.isFinite(number)
            ? number.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: digits })
            : "—";
    };
    const normalizeRisk = (value) => String(value || "").toUpperCase();

    const sourceSelect = $("sim-source-mandi");
    const destinationSelect = $("sim-destination-mandi");
    const quantityInput = $("sim-quantity");
    const destinationQuantityInput = $("sim-destination-quantity");
    const percentageInput = $("sim-pct");
    const percentageLabel = $("sim-pct-val");
    const runButton = $("sim-run");
    const snapshot = $("sim-snapshot");
    const status = $("sim-status");
    const summary = $("sim-summary");
    const resultContainer = $("sim-result");

    // This script is also kept beside the legacy dashboard backup. It only runs
    // when the new two-mandi simulator controls are present.
    if (!sourceSelect || !destinationSelect || !runButton) return;

    let mandis = [];

    function setConnection(ok) {
        const text = document.getElementById("sim-conn-text");
        const box = document.getElementById("sim-conn");
        if (text) text.textContent = ok ? "Backend connected" : "Backend unreachable";
        if (box) box.classList.toggle("is-error", !ok);
    }

    function showStatus(message, isError = false) {
        status.textContent = message;
        status.classList.toggle("is-error", isError);
        status.hidden = !message;
    }

    async function requestJson(url, options) {
        let response;
        try {
            response = await fetch(url, options);
        } catch (error) {
            throw new Error(
                `Cannot reach the Flask backend at ${API_BASE}. Check that Flask is running, ` +
                "the address in js/api-config.js is correct, and both devices are on the same network."
            );
        }

        let data;
        try {
            data = await response.json();
        } catch (error) {
            throw new Error("The backend returned a response that is not valid JSON.");
        }

        if (!response.ok) {
            throw new Error(data.error || data.message || `Backend error (${response.status}).`);
        }
        if (!data || typeof data !== "object") {
            throw new Error("The backend returned an unexpected response.");
        }
        return data;
    }

    function findMandi(id) {
        return mandis.find((mandi) => Number(mandi.mandi_id) === Number(id));
    }

    function formatMarketSnapshot(mandi) {
        if (!mandi) return "";
        const capacity = mandi.capacity_tonnes == null
            ? "capacity unavailable"
            : `${formatNumber(mandi.capacity_tonnes)} tonnes/day capacity`;
        const demoTag = mandi.latest_arrival_is_demo ? " (demo data)" : "";
        const arrival = mandi.latest_arrival == null
            ? "no latest arrival recorded"
            : `${formatNumber(mandi.latest_arrival)} tonnes latest arrival${demoTag}`;
        return `${mandi.mandi_name}: ${capacity}; ${arrival}.`;
    }

    function syncDestinationOptions() {
        const sourceId = sourceSelect.value;
        Array.from(destinationSelect.options).forEach((option) => {
            option.disabled = option.value === sourceId;
        });

        if (destinationSelect.value === sourceId) {
            const replacement = Array.from(destinationSelect.options)
                .find((option) => option.value && option.value !== sourceId && !option.disabled);
            destinationSelect.value = replacement ? replacement.value : "";
        }
        updateSnapshot();
    }

    function updateSnapshot() {
        const source = findMandi(sourceSelect.value);
        const destination = findMandi(destinationSelect.value);
        if (!source || !destination) {
            snapshot.textContent = "Select two different mandis to view their stored market information.";
            return;
        }
        snapshot.textContent = `${formatMarketSnapshot(source)} ${formatMarketSnapshot(destination)} ` +
            "Risk calculations use the backend's stored inputs, not these latest-arrival display figures.";
    }

    function populateMandis(records) {
        mandis = records;
        sourceSelect.replaceChildren();
        destinationSelect.replaceChildren();

        records.forEach((mandi) => {
            const sourceOption = document.createElement("option");
            sourceOption.value = String(mandi.mandi_id);
            sourceOption.textContent = mandi.mandi_name;
            sourceSelect.appendChild(sourceOption);

            const destinationOption = document.createElement("option");
            destinationOption.value = String(mandi.mandi_id);
            destinationOption.textContent = mandi.mandi_name;
            destinationSelect.appendChild(destinationOption);
        });

        if (records.length > 1) {
            sourceSelect.value = String(records[0].mandi_id);
            destinationSelect.value = String(records[1].mandi_id);
        }
        syncDestinationOptions();
    }

    function riskCard(title, risk) {
        if (!risk) throw new Error(`The backend response is missing risk data for ${title}.`);
        const level = normalizeRisk(risk.risk_level);
        const score = Math.max(0, Math.min(Number(risk.risk_score) || 0, 100));
        const levelClass = ["LOW", "MEDIUM", "HIGH"].includes(level) ? level : "MEDIUM";
        return `
            <article class="sim-card">
                <h3 class="sim-card-title">${escapeHtml(title)}</h3>
                <span class="sim-badge sim-${levelClass}">${escapeHtml(level || "UNKNOWN")}</span>
                <div class="sim-score">${formatNumber(score, 0)}<span class="sim-score-max">/100</span></div>
                <div class="sim-track"><div class="sim-fill sim-${levelClass}" style="width:${score}%"></div></div>
                <p class="sim-meta">${formatNumber(risk.utilization_percent)}% of mandi capacity</p>
                <p class="sim-explain">${escapeHtml(risk.explanation || "")}</p>
                <p class="sim-explain">Projected load: ${formatNumber(risk.projected_load)} tonnes</p>
            </article>`;
    }

    function stat(label, value) {
        return `<div class="sim-stat"><span class="sim-stat-label">${escapeHtml(label)}</span><span class="sim-stat-value">${escapeHtml(value)}</span></div>`;
    }

    function render(data, input) {
        const sourceBefore = data.source && data.source.risk_before;
        const sourceAfter = data.source && data.source.risk_after;
        const destinationBefore = data.destination && data.destination.risk_before;
        const destinationAfter = data.destination && data.destination.risk_after;
        if (!sourceBefore || !sourceAfter || !destinationBefore || !destinationAfter) {
            throw new Error("The backend response is missing the source or destination before/after risk objects.");
        }

        const sourceDelta = Number(sourceBefore.risk_score) - Number(sourceAfter.risk_score);
        const destinationDelta = Number(destinationAfter.risk_score) - Number(destinationBefore.risk_score);
        const redirected = Number(data.redirected_quantity_tonnes);
        const remaining = input.expectedHarvest - redirected;
        const destinationAfterHarvest = input.destinationHarvest + redirected;
        const pct = Number(data.redirect_percentage);
        const sourceName = data.source.mandi || input.sourceMandi.mandi_name;
        const destinationName = data.destination.mandi || input.destinationMandi.mandi_name;

        summary.textContent =
            `${formatNumber(pct, 0)}% (${formatNumber(redirected)} tonnes) redirected from ${sourceName} to ${destinationName}. ` +
            `Source risk score: ${formatNumber(sourceBefore.risk_score, 0)} → ${formatNumber(sourceAfter.risk_score, 0)}. ` +
            `Destination risk score: ${formatNumber(destinationBefore.risk_score, 0)} → ${formatNumber(destinationAfter.risk_score, 0)}.`;

        resultContainer.innerHTML = `
            <div class="sim-compare">
                ${riskCard(`${sourceName} · Before`, sourceBefore)}
                ${riskCard(`${sourceName} · After redirection`, sourceAfter)}
                ${riskCard(`${destinationName} · Before`, destinationBefore)}
                ${riskCard(`${destinationName} · After receiving supply`, destinationAfter)}
            </div>
            <div class="sim-stats">
                ${stat("Quantity redirected", `${formatNumber(redirected)} tonnes`)}
                ${stat("Remaining at source", `${formatNumber(remaining)} tonnes`)}
                ${stat("Destination harvest after", `${formatNumber(destinationAfterHarvest)} tonnes`)}
            </div>
            <p class="sim-note">
                Source risk score ${sourceDelta > 0 ? "decreased" : sourceDelta < 0 ? "increased" : "did not change"} by ${formatNumber(Math.abs(sourceDelta), 0)} points. 
                Destination risk score ${destinationDelta > 0 ? "increased" : destinationDelta < 0 ? "decreased" : "did not change"} by ${formatNumber(Math.abs(destinationDelta), 0)} points.
                The simulation is read-only; it does not modify database records.
            </p>`;
    }

    function showError(message) {
        summary.textContent = "";
        resultContainer.innerHTML = `<p class="sim-error" role="alert">${escapeHtml(message)}</p>`;
    }

    async function runSimulation() {
        const sourceMandi = findMandi(sourceSelect.value);
        const destinationMandi = findMandi(destinationSelect.value);
        const expectedHarvest = Number(quantityInput.value);
        const destinationHarvest = Number(destinationQuantityInput.value || 0);
        const redirectPercentage = Number(percentageInput.value);

        if (!sourceMandi || !destinationMandi) {
            showError("Select both a source mandi and a destination mandi.");
            return;
        }
        if (Number(sourceMandi.mandi_id) === Number(destinationMandi.mandi_id)) {
            showError("Source and destination mandis must be different.");
            return;
        }
        if (!Number.isFinite(expectedHarvest) || expectedHarvest <= 0) {
            showError("Enter an expected harvest quantity greater than 0 tonnes.");
            return;
        }
        if (!Number.isFinite(destinationHarvest) || destinationHarvest < 0) {
            showError("Destination's existing harvest must be 0 or more tonnes.");
            return;
        }
        if (!Number.isFinite(redirectPercentage) || redirectPercentage < 0 || redirectPercentage > 100) {
            showError("Choose a redirection percentage between 0 and 100.");
            return;
        }

        runButton.disabled = true;
        showStatus("Calculating both mandi risk results using backend data...");
        resultContainer.replaceChildren();
        summary.textContent = "";

        try {
            const data = await requestJson(`${API_BASE}/what-if`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    source_mandi_id: Number(sourceMandi.mandi_id),
                    destination_mandi_id: Number(destinationMandi.mandi_id),
                    crop_name: CROP_NAME,
                    expected_harvest: expectedHarvest,
                    destination_expected_harvest: destinationHarvest,
                    redirect_percentage: redirectPercentage
                })
            });
            render(data, {
                expectedHarvest,
                destinationHarvest,
                sourceMandi,
                destinationMandi
            });
            showStatus("Simulation completed. No database records were changed.");
        } catch (error) {
            showStatus(error.message, true);
            showError(error.message);
        } finally {
            runButton.disabled = false;
        }
    }

    async function initialize() {
        runButton.disabled = true;
        showStatus("Loading mandi list from the backend...");
        $("sim-unit").textContent = UNIT;
        percentageLabel.textContent = percentageInput.value;

        try {
            const data = await requestJson(`${API_BASE}/mandis`, { method: "GET" });
            if (!Array.isArray(data.mandis) || data.mandis.length < 2) {
                throw new Error("The backend must return at least two mandi records.");
            }
            populateMandis(data.mandis);
            setConnection(true);
            showStatus(`Loaded ${mandis.length} mandis and their stored Tomato market details.`);
            runButton.disabled = false;
        } catch (error) {
            setConnection(false);
            showStatus(error.message, true);
            showError(error.message);
        }
    }

    sourceSelect.addEventListener("change", syncDestinationOptions);
    destinationSelect.addEventListener("change", updateSnapshot);
    percentageInput.addEventListener("input", () => {
        percentageLabel.textContent = percentageInput.value;
    });
    runButton.addEventListener("click", runSimulation);

    initialize();
})();
