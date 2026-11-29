
/* ==========================================
   HARVESTGUARD - DASHBOARD
   Connects the dashboard to the Flask API.
   Supported crop: Tomato
   Quantity unit: tonnes
   ========================================== */

"use strict";

const API_BASE = (
    window.HARVESTGUARD_API_BASE ||
    "http://127.0.0.1:5000/api"
).replace(/\/$/, "");


const elements = {

    form: document.getElementById("harvestForm"),

    crop: document.getElementById("crop"),

    mandi: document.getElementById("mandi"),

    quantity: document.getElementById("quantity"),

    harvestDate: document.getElementById("harvestDate"),

    submitButton: document.getElementById("submitButton"),

    buttonLabel: document.getElementById("buttonLabel"),

    buttonSpinner: document.getElementById("buttonSpinner"),

    statusMessage: document.getElementById("statusMessage"),

    preview: document.getElementById("harvestPreview"),

    previewCrop: document.getElementById("previewCrop"),

    previewMandi: document.getElementById("previewMandi"),

    previewQuantity: document.getElementById("previewQuantity"),

    previewDate: document.getElementById("previewDate"),

    previewCountdown: document.getElementById("previewCountdown"),

    riskSection: document.getElementById("risk"),

    riskLabel: document.getElementById("riskLabel"),

    riskScore: document.getElementById("riskScore"),

    riskBar: document.getElementById("riskBar"),

    riskExplanation: document.getElementById("riskExplanation"),

    expectedArrivals: document.getElementById("expectedArrivals"),

    weather: document.getElementById("weather"),

    resultSource: document.getElementById("resultSource")

};


// Store mandi records using their database IDs.
const mandiById = new Map();

let mandisLoaded = false;

let isSubmitting = false;


/* ==========================================
   GENERAL HELPERS
   ========================================== */

function getLocalDateString() {

    const now = new Date();

    const year = now.getFullYear();

    const month = String(now.getMonth() + 1).padStart(2, "0");

    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;

}


function formatNumber(value, maximumFractionDigits = 2) {

    return new Intl.NumberFormat("en-IN", {

        minimumFractionDigits: 0,

        maximumFractionDigits

    }).format(value);

}


function formatTonnes(value) {

    if (value === null || value === undefined || value === "") {

        return "Not available";

    }

    const number = Number(value);

    if (!Number.isFinite(number)) {

        return "Not available";

    }

    return `${formatNumber(number)} tonnes`;

}


function formatDate(dateString) {

    if (!dateString) return "—";

    const parts = dateString.split("-").map(Number);

    if (
        parts.length !== 3 ||
        parts.some(part => !Number.isInteger(part))
    ) {

        return dateString;

    }

    const date = new Date(
        parts[0],
        parts[1] - 1,
        parts[2]
    );

    return new Intl.DateTimeFormat("en-IN", {

        day: "numeric",

        month: "short",

        year: "numeric"

    }).format(date);

}


function daysFromToday(dateString) {

    const [year, month, day] = dateString.split("-").map(Number);

    const selectedUtc = Date.UTC(
        year,
        month - 1,
        day
    );

    const today = new Date();

    const todayUtc = Date.UTC(
        today.getFullYear(),
        today.getMonth(),
        today.getDate()
    );

    return Math.round(
        (selectedUtc - todayUtc) / 86400000
    );

}


/* ==========================================
   STATUS AND BUTTON STATE
   ========================================== */

function showStatus(message, type = "info") {

    elements.statusMessage.textContent = message;

    elements.statusMessage.className =
        `hg-status-message is-${type}`;

    elements.statusMessage.hidden = false;

}


function hideStatus() {

    elements.statusMessage.textContent = "";

    elements.statusMessage.className = "hg-status-message";

    elements.statusMessage.hidden = true;

}


function setButtonLoading(loading) {

    elements.submitButton.disabled =
        loading || !mandisLoaded;

    elements.submitButton.classList.toggle(
        "is-loading",
        loading
    );

    elements.submitButton.setAttribute(
        "aria-busy",
        String(loading)
    );

    elements.buttonSpinner.hidden = !loading;

    elements.buttonLabel.textContent = loading
        ? "Analysing market risk..."
        : "Analyse market risk";

}


/* ==========================================
   FORM CONFIGURATION
   ========================================== */

function configureForm() {

    // Only Tomato is supported currently.
    elements.crop.replaceChildren(
        new Option("🍅 Tomato", "Tomato")
    );

    elements.crop.value = "Tomato";


    // Backend quantity unit is tonnes.
    elements.quantity.min = "0.001";

    elements.quantity.step = "any";

    elements.quantity.inputMode = "decimal";

    elements.quantity.placeholder = "e.g. 1.5";


    // Update quantity label.
    const quantityLabel = document.querySelector(
        'label[for="quantity"]'
    );

    if (quantityLabel) {

        quantityLabel.textContent =
            "Expected harvest quantity (tonnes)";

    }


    // Update the unit shown inside the input.
    const quantityUnit = document.querySelector(
        ".hg-input-unit"
    );

    if (quantityUnit) {

        quantityUnit.textContent = "tonnes";

    }


    const quantityHint = document.getElementById(
        "quantityHint"
    );

    if (quantityHint) {

        quantityHint.textContent =
            "Enter the expected harvest quantity in tonnes. Example: 1.5 tonnes.";

    }


    // Prevent past dates.
    elements.harvestDate.min = getLocalDateString();


    elements.mandi.disabled = true;

    elements.submitButton.disabled = true;

}


/* ==========================================
   API REQUEST HELPER
   ========================================== */

async function apiRequest(endpoint, options = {}) {

    let response;


    const requestOptions = {

        ...options,

        headers: {

            Accept: "application/json",

            ...(options.headers || {})

        }

    };


    try {

        response = await fetch(
            `${API_BASE}${endpoint}`,
            requestOptions
        );

    } catch (error) {

        throw new Error(
            "Cannot connect to HarvestGuard. Check that the Flask backend is running and that js/api-config.js contains the correct backend address."
        );

    }


    let result;

    try {

        result = await response.json();

    } catch (error) {

        throw new Error(
            "The backend returned a response that was not valid JSON."
        );

    }


    if (!response.ok) {

        throw new Error(
            result.error ||
            result.message ||
            `Backend error (${response.status}).`
        );

    }


    return result;

}


/* ==========================================
   UPDATE LIVE MARKET OVERVIEW
   Uses actual GET /api/mandis data
   ========================================== */

function updateMarketOverview(mandis) {

    const totalMandis = mandis.length;

    // Count mandis that have a recorded latest arrival.
    const arrivalCount = mandis.filter(mandi => {

        return mandi.latest_arrival !== null &&
               mandi.latest_arrival !== undefined &&
               Number.isFinite(Number(mandi.latest_arrival));

    }).length;


    // Count mandis that have a valid capacity value.
    const capacityCount = mandis.filter(mandi => {

        return mandi.capacity_tonnes !== null &&
               mandi.capacity_tonnes !== undefined &&
               Number.isFinite(Number(mandi.capacity_tonnes)) &&
               Number(mandi.capacity_tonnes) > 0;

    }).length;


    // Update the dashboard figures.
    document.getElementById("totalMandis").textContent =
        totalMandis;

    document.getElementById("arrivalMandis").textContent =
        arrivalCount;

    document.getElementById("capacityMandis").textContent =
        capacityCount;


    // Update backend connection status.
    const status = document.getElementById("backendStatus");

    status.classList.remove("is-error");

    status.classList.add("is-connected");

    status.innerHTML = `
        <span class="hg-live-dot"></span>
        Live backend data
    `;

}

/* ==========================================
   LOAD MANDIS
   GET /api/mandis
   ========================================== */

async function loadMandis() {

    elements.mandi.disabled = true;

    elements.mandi.replaceChildren(
        new Option("Loading mandis...", "")
    );


    try {

        const result = await apiRequest("/mandis");


        if (
            !result ||
            !Array.isArray(result.mandis)
        ) {

            throw new Error(
                "The backend did not return a valid mandi list."
            );

        }


        const validMandis = result.mandis.filter(mandi => {

            return mandi &&
                Number.isInteger(Number(mandi.mandi_id)) &&
                Number(mandi.mandi_id) > 0 &&
                typeof mandi.mandi_name === "string" &&
                mandi.mandi_name.trim().length > 0;

        });


        if (validMandis.length === 0) {

            throw new Error(
                "No mandi records were found in the database."
            );

        }

        // Update the dashboard overview using backend records.
        updateMarketOverview(validMandis);


        mandiById.clear();

        elements.mandi.replaceChildren(
            new Option("Choose a mandi", "")
        );


        validMandis.forEach(mandi => {

            const id = Number(mandi.mandi_id);

            mandiById.set(id, mandi);

            elements.mandi.add(
                new Option(
                    mandi.mandi_name,
                    String(id)
                )
            );

        });


        mandisLoaded = true;

        elements.mandi.disabled = false;

        elements.submitButton.disabled = false;

        hideStatus();

        updateHarvestPreview();


    } catch (error) {

        console.error(
            "Could not load mandi list:",
            error
        );


        mandiById.clear();

        mandisLoaded = false;

        const status = document.getElementById("backendStatus");

        status.classList.remove("is-connected");
        status.classList.add("is-error");

        status.innerHTML = `
            <span class="hg-live-dot"></span>
            Backend unavailable
        `;

        document.getElementById("totalMandis").textContent = "—";
        document.getElementById("arrivalMandis").textContent = "—";
        document.getElementById("capacityMandis").textContent = "—";

        elements.mandi.replaceChildren(
            new Option("Unable to load mandis", "")
        );

        elements.mandi.disabled = true;

        elements.submitButton.disabled = true;

        showStatus(
            error.message,
            "error"
        );

    }

}


/* ==========================================
   HARVEST PREVIEW
   ========================================== */

function updateHarvestPreview() {

    const mandiId = Number(elements.mandi.value);

    const selectedMandi = mandiById.get(mandiId);


    const quantityText = elements.quantity.value.trim();

    const quantity = Number(quantityText);


    const harvestDate = elements.harvestDate.value;


    const validQuantity =
        quantityText !== "" &&
        Number.isFinite(quantity) &&
        quantity >= 0.001;


    const validDate =
        harvestDate !== "" &&
        harvestDate >= getLocalDateString();


    if (
        !mandisLoaded ||
        !selectedMandi ||
        !validQuantity ||
        !validDate
    ) {

        elements.preview.hidden = true;

        return;

    }


    elements.previewCrop.textContent = "Tomato";

    elements.previewMandi.textContent =
        selectedMandi.mandi_name;

    elements.previewQuantity.textContent =
        formatTonnes(quantity);

    elements.previewDate.textContent =
        formatDate(harvestDate);


    const days = daysFromToday(harvestDate);

    elements.previewCountdown.textContent =
        days === 0
            ? "Today"
            : `In ${days} day${days === 1 ? "" : "s"}`;


    elements.preview.hidden = false;

}


/* ==========================================
   CLEAR PREVIOUS RISK RESULTS
   ========================================== */

function clearRiskResult() {

    elements.riskSection.hidden = true;


    elements.riskLabel.textContent = "";

    elements.riskLabel.className = "risk-badge";


    elements.riskScore.textContent = "";

    elements.riskExplanation.textContent = "";


    elements.expectedArrivals.textContent = "—";

    elements.weather.textContent = "—";

    elements.resultSource.textContent = "";


    elements.riskBar.style.width = "0%";

    elements.riskBar.style.backgroundColor = "";


    elements.riskBar.parentElement.setAttribute(
        "aria-valuenow",
        "0"
    );

}


/* ==========================================
   FORM VALIDATION
   ========================================== */

function validateForm() {

    [
        elements.crop,
        elements.mandi,
        elements.quantity,
        elements.harvestDate

    ].forEach(field => field.setCustomValidity(""));


    if (!mandisLoaded) {

        showStatus(
            "Mandi information is unavailable. Please check the backend connection.",
            "error"
        );

        return false;

    }


    if (elements.crop.value !== "Tomato") {

        elements.crop.setCustomValidity(
            "Tomato is the currently supported crop."
        );

        elements.crop.reportValidity();

        return false;

    }


    if (!mandiById.has(Number(elements.mandi.value))) {

        elements.mandi.setCustomValidity(
            "Please select a destination mandi."
        );

        elements.mandi.reportValidity();

        return false;

    }


    const quantityText = elements.quantity.value.trim();

    const quantity = Number(quantityText);


    if (
        quantityText === "" ||
        !Number.isFinite(quantity) ||
        quantity < 0.001
    ) {

        elements.quantity.setCustomValidity(
            "Enter a valid harvest quantity of at least 0.001 tonnes."
        );

        elements.quantity.reportValidity();

        return false;

    }


    if (!elements.harvestDate.value) {

        elements.harvestDate.setCustomValidity(
            "Please select your expected harvest date."
        );

        elements.harvestDate.reportValidity();

        return false;

    }


    if (elements.harvestDate.value < getLocalDateString()) {

        elements.harvestDate.setCustomValidity(
            "The harvest date cannot be in the past."
        );

        elements.harvestDate.reportValidity();

        return false;

    }


    return true;

}


/* ==========================================
   DISPLAY RISK RESULT
   POST /api/calculate-risk

   Backend response:
   {
       mandi,
       crop,
       capacity_source,
       inputs: { ... },
       risk: { ... }
   }
   ========================================== */

function displayRisk(result) {

    const risk = result && result.risk;

    const inputs = result && result.inputs;


    if (!risk || !inputs) {

        throw new Error(
            "The backend response is missing its risk or input details."
        );

    }


    const level = String(
        risk.risk_level || ""
    ).toUpperCase();


    const score = Number(risk.risk_score);


    if (
        !(["LOW", "MEDIUM", "HIGH"].includes(level)) ||
        risk.risk_score === null ||
        risk.risk_score === undefined ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > 100
    ) {

        throw new Error(
            "The backend returned an invalid risk level or score."
        );

    }


    // Risk level.
    elements.riskLabel.textContent = level;

    elements.riskLabel.className =
        `risk-badge risk-${level.toLowerCase()}`;


    // Risk score.
    elements.riskScore.textContent =
        `${formatNumber(score, 1)}/100`;


    // Progress bar.
    const boundedScore = Math.max(
        0,
        Math.min(100, score)
    );

    elements.riskBar.style.width =
        `${boundedScore}%`;


    elements.riskBar.style.backgroundColor =
        level === "HIGH"
            ? "#d94c46"
            : level === "MEDIUM"
                ? "#d69a28"
                : "#2b9257";


    elements.riskBar.parentElement.setAttribute(
        "aria-valuenow",
        String(Math.round(boundedScore))
    );


    // Risk explanation.
    elements.riskExplanation.textContent =
        risk.explanation ||
        "The backend did not provide an additional explanation.";


    // Average arrivals from the previous seven days.
    elements.expectedArrivals.textContent =
        formatTonnes(inputs.current_arrivals);


    // Weather.
    elements.weather.textContent =
        inputs.weather || "Not available";


    // Capacity source.
    const selectedMandi = result.mandi || "the selected mandi";

    const capacitySource = result.capacity_source
        ? ` Capacity information source: ${String(result.capacity_source).replaceAll("_", " ")}.`
        : "";


    elements.resultSource.textContent =
        `Calculated for ${selectedMandi} using the backend's stored mandi and weather data.${capacitySource} The arrivals figure is the average for the previous seven days. The selected harvest date is kept in your plan; the current risk API uses the earliest available forecast from today onwards.`;


    elements.riskSection.hidden = false;

}


/* ==========================================
   SUBMIT HARVEST DETAILS
   POST /api/calculate-risk
   ========================================== */

elements.form.addEventListener("submit", async event => {

    event.preventDefault();


    if (isSubmitting) return;


    hideStatus();


    if (!validateForm()) return;


    const mandiId = Number(elements.mandi.value);

    const quantity = Number(elements.quantity.value);

    const selectedMandi = mandiById.get(mandiId);


    if (!selectedMandi) {

        showStatus(
            "Please select a valid mandi.",
            "error"
        );

        return;

    }


    isSubmitting = true;

    setButtonLoading(true);

    clearRiskResult();


    showStatus(
        "Checking mandi arrivals and weather conditions...",
        "loading"
    );


    try {

        // Exact request format expected by Member 2's backend.
        // The harvest date is not sent because the current backend
        // does not use it in the risk calculation.

        const requestBody = {

            mandi_id: mandiId,

            crop_name: "Tomato",

            expected_harvest: quantity

        };


        const result = await apiRequest(
            "/calculate-risk",
            {

                method: "POST",

                headers: {

                    "Content-Type": "application/json"

                },

                body: JSON.stringify(requestBody)

            }
        );


        displayRisk(result);


        showStatus(
            "Market risk analysis completed successfully.",
            "success"
        );


        elements.riskSection.scrollIntoView({

            behavior: "smooth",

            block: "start"

        });


    } catch (error) {

        console.error(
            "HarvestGuard risk calculation failed:",
            error
        );


        showStatus(
            error.message,
            "error"
        );


    } finally {

        isSubmitting = false;

        setButtonLoading(false);

    }

});


/* ==========================================
   WHEN THE USER EDITS THE FORM
   ========================================== */

function handleFormChange(event) {

    if (isSubmitting) return;


    if (
        event.target &&
        typeof event.target.setCustomValidity === "function"
    ) {

        event.target.setCustomValidity("");

    }


    clearRiskResult();

    hideStatus();

    updateHarvestPreview();

}


elements.form.addEventListener(
    "input",
    handleFormChange
);


elements.form.addEventListener(
    "change",
    handleFormChange
);


/* ==========================================
   INITIALISE DASHBOARD
   ========================================== */

async function initialiseDashboard() {

    configureForm();

    clearRiskResult();

    elements.preview.hidden = true;

    await loadMandis();

}


initialiseDashboard();