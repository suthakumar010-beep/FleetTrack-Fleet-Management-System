"use strict";

/* =========================================================
   FLEETTRACK - COMPLETE MAIN JAVASCRIPT
   Vehicles | Drivers | Trips | Dashboard | CRUD
   Cost/KM | Trip Cost | License Upload | Notifications
   GPS API | GPS Simulation | Driver Attendance
========================================================= */

const API_URL = "http://localhost:3000/api";

let vehicles = [];
let drivers = [];
let trips = [];

let urlVehicleStatus = "";
let urlDriverStatus = "";
let urlTripStatus = "";

let currentEntity = "";
let currentRecordId = null;
let toastTimer = null;

/* =========================================================
   GPS GLOBAL VARIABLES
========================================================= */

let gpsData = [];
let gpsSimulationTimer = null;
let gpsSimulationRunning = false;

/* =========================================================
   LOADER
========================================================= */

function showLoader(message = "Loading fleet data...") {
    const loader = document.getElementById("pageLoader");
    const loaderText = document.getElementById("loaderText");

    if (!loader) return;

    if (loaderText) {
        loaderText.textContent = message;
    }

    loader.classList.remove("hidden");
}

function hideLoader() {
    const loader = document.getElementById("pageLoader");

    if (loader) {
        loader.classList.add("hidden");
    }
}

/* =========================================================
   API HELPERS
========================================================= */

async function apiRequest(endpoint, options = {}) {
    const headers = {
        ...(options.body instanceof FormData
            ? {}
            : { "Content-Type": "application/json" }),
        ...options.headers
    };

    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            result.message ||
            result.error ||
            `Request failed: ${response.status}`
        );
    }

    return result;
}

function extractRows(result, entity = "") {
    if (Array.isArray(result)) {
        return result;
    }

    if (!result || typeof result !== "object") {
        return [];
    }

    const possibleKeys = [
        "data",
        "rows",
        "vehicles",
        "drivers",
        "trips",
        "attendance",
        "records",
        entity
    ];

    for (const key of possibleKeys) {
        if (key && Array.isArray(result[key])) {
            return result[key];
        }
    }

    return [];
}

/* =========================================================
   GENERAL HELPERS
========================================================= */

function showToast(message, type = "success") {
    let toast = document.getElementById("toast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "toast";
        toast.className = "toast";
        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.className = `toast show ${type}`;

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[character]));
}

function formatDate(value) {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleDateString("en-IN");
}

function formatCurrency(value) {
    const number = Number(value || 0);

    return number.toLocaleString("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    });
}

function formatNumber(value) {
    const number = Number(value || 0);

    return number.toLocaleString("en-IN", {
        maximumFractionDigits: 2
    });
}

function getToday() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function statusClass(status) {
    return String(status || "")
        .toLowerCase()
        .trim()
        .replace(/\s+/g, "-");
}

function normalizeStatus(status) {
    return String(status || "Unknown")
        .trim()
        .replace(/\b\w/g, character => character.toUpperCase());
}

function normalizeFilterStatus(status) {
    return String(status || "")
        .toLowerCase()
        .trim()
        .replace(/\s+/g, " ");
}

function statusBadge(status) {
    const normalized = normalizeStatus(status);

    return `
        <span class="status-badge ${statusClass(normalized)}">
            ${escapeHTML(normalized)}
        </span>
    `;
}

function updateElement(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

/* =========================================================
   DATE HELPER
   Avoids timezone shifting for YYYY-MM-DD values.
========================================================= */

function parseLocalDate(dateValue) {
    if (!dateValue) return null;

    const value = String(dateValue).slice(0, 10);
    const parts = value.split("-");

    if (parts.length !== 3) {
        const parsed = new Date(dateValue);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    const [year, month, day] = parts.map(Number);

    const date = new Date(year, month - 1, day);

    if (Number.isNaN(date.getTime())) {
        return null;
            }

    return date;
}

function daysUntil(dateValue) {
    const target = parseLocalDate(dateValue);

    if (!target) return Infinity;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    target.setHours(0, 0, 0, 0);

    return Math.ceil(
        (target.getTime() - today.getTime()) /
        (1000 * 60 * 60 * 24)
    );
}

/* =========================================================
   VEHICLE COST HELPERS
========================================================= */

function getDefaultCostPerKm(vehicleType) {
    const type = String(vehicleType || "")
        .toLowerCase()
        .trim();

    if (type.includes("truck")) return 25;
    if (type.includes("van")) return 15;
    if (type.includes("car")) return 12;

    return 0;
}

function getVehicleCostPerKm(vehicle) {
    if (!vehicle) return 0;

    const cost = Number(vehicle.cost_per_km);

    if (
        vehicle.cost_per_km !== undefined &&
        vehicle.cost_per_km !== null &&
        vehicle.cost_per_km !== "" &&
        Number.isFinite(cost) &&
        cost >= 0
    ) {
        return cost;
    }

    return getDefaultCostPerKm(vehicle.vehicle_type);
}

/* =========================================================
   DATA LOADING
========================================================= */

async function loadVehicles() {
    const result = await apiRequest("/vehicles");

    vehicles = extractRows(result, "vehicles");

    return vehicles;
}

async function loadDrivers() {
    const result = await apiRequest("/drivers");

    drivers = extractRows(result, "drivers");

    return drivers;
}

async function loadTrips() {
    const result = await apiRequest("/trips");

    trips = extractRows(result, "trips");

    return trips;
}

/* =========================================================
   GPS API FUNCTIONS
========================================================= */

async function gpsApiGetLocations() {
    const result = await apiRequest("/gps");

    gpsData = extractRows(result, "gps");

    return gpsData;
}

async function gpsApiGetVehicle(vehicleId) {
    if (!vehicleId) {
        throw new Error("Vehicle ID is required");
    }

    return await apiRequest(`/gps/${encodeURIComponent(vehicleId)}`);
}

async function gpsApiUpdateLocation(location) {
    if (!location) {
        throw new Error("GPS location data is required");
    }

    const vehicleId = Number(location.vehicle_id);
    const latitude = Number(location.latitude);
    const longitude = Number(location.longitude);
    const speed = Number(location.speed ?? 0);

    if (!Number.isInteger(vehicleId) || vehicleId <= 0) {
        throw new Error("Invalid vehicle ID");
    }

    if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90
    ) {
        throw new Error("Invalid GPS latitude");
    }

    if (
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
    ) {
        throw new Error("Invalid GPS longitude");
    }

    if (!Number.isFinite(speed) || speed < 0) {
        throw new Error("Invalid GPS speed");
    }

    const payload = {
        vehicle_id: vehicleId,
        latitude,
        longitude,
        speed,
        status: speed > 0 ? "Moving" : "Stopped"
    };

    return await apiRequest("/gps", {
        method: "POST",
        body: JSON.stringify(payload)
    });
}

/*
   Initialize GPS for every vehicle that does not
   already have a location record.

   Demo location: Puducherry area.
*/

async function gpsApiInitializeVehicles() {
    const currentLocations = await gpsApiGetLocations();

    const locationMap = new Map(
        currentLocations.map(location => [
            String(location.vehicle_id),
            location
        ])
    );

    const centerLatitude = 11.9416;
    const centerLongitude = 79.8083;

    for (const vehicle of vehicles) {
        const vehicleId = vehicle.vehicle_id ?? vehicle.id;

        if (!vehicleId) continue;

        const existingLocation = locationMap.get(String(vehicleId));

        const hasCoordinates =
            existingLocation &&
            existingLocation.latitude !== null &&
            existingLocation.latitude !== undefined &&
            existingLocation.longitude !== null &&
            existingLocation.longitude !== undefined;

        if (hasCoordinates) continue;

        const latitude =
            centerLatitude + (Math.random() - 0.5) * 0.04;

        const longitude =
            centerLongitude + (Math.random() - 0.5) * 0.04;

        await gpsApiUpdateLocation({
            vehicle_id: vehicleId,
            latitude,
            longitude,
            speed: 0
        });
    }

    return await gpsApiGetLocations();
}

/* =========================================================
   GPS MOVEMENT SIMULATION
========================================================= */

async function gpsApiSimulateMovement() {
    try {
        const currentLocations = await gpsApiGetLocations();

        for (const vehicle of currentLocations) {
            if (
                vehicle.latitude === null ||
                vehicle.latitude === undefined ||
                vehicle.longitude === null ||
                vehicle.longitude === undefined
            ) {
                continue;
            }

            const currentLatitude = Number(vehicle.latitude);
            const currentLongitude = Number(vehicle.longitude);

            const latitudeChange =
                (Math.random() - 0.5) * 0.001;

            const longitudeChange =
                (Math.random() - 0.5) * 0.001;

            const newLatitude =
                currentLatitude + latitudeChange;

            const newLongitude =
                currentLongitude + longitudeChange;

            const moving = Math.random() > 0.25;

            const speed = moving
                ? Math.floor(Math.random() * 60) + 10
                : 0;

            await gpsApiUpdateLocation({
                vehicle_id: vehicle.vehicle_id,
                latitude: newLatitude,
                longitude: newLongitude,
                speed
            });
        }
                gpsData = await gpsApiGetLocations();

        console.log("GPS simulation updated");

        return gpsData;

    } catch (error) {
        console.error("GPS simulation error:", error);
        throw error;
    }
}

function gpsApiStartSimulation(interval = 5000) {
    if (gpsSimulationRunning) {
        console.log("GPS simulation is already running");
        return;
    }

    gpsSimulationRunning = true;

    gpsSimulationTimer = setInterval(async () => {
        try {
            await gpsApiSimulateMovement();
        } catch (error) {
            console.error("GPS simulation interval error:", error);
        }
    }, interval);

    console.log("GPS simulation started");
}

function gpsApiStopSimulation() {
    if (gpsSimulationTimer) {
        clearInterval(gpsSimulationTimer);
        gpsSimulationTimer = null;
    }

    gpsSimulationRunning = false;

    console.log("GPS simulation stopped");
}

async function gpsApiRefresh() {
    try {
        return await gpsApiGetLocations();
    } catch (error) {
        console.error("GPS refresh error:", error);
        throw error;
    }
}

/* =========================================================
   REFRESH ALL FLEET DATA
========================================================= */

async function refreshData() {
    showLoader("Loading fleet data...");

    try {
        const [
            vehicleResult,
            driverResult,
            tripResult
        ] = await Promise.all([
            apiRequest("/vehicles"),
            apiRequest("/drivers"),
            apiRequest("/trips")
        ]);

        vehicles = extractRows(vehicleResult, "vehicles");
        drivers = extractRows(driverResult, "drivers");
        trips = extractRows(tripResult, "trips");

        renderDashboard();
        renderVehicles();
        renderDrivers();
        renderTrips();
        renderRecentTrips();

        if (typeof FleetNotifications !== "undefined") {
            FleetNotifications.render();
        }

    } catch (error) {
        console.error("Fleet data loading error:", error);

        showToast(
            error.message || "Unable to load fleet data",
            "error"
        );

    } finally {
        hideLoader();
    }
}

/* =========================================================
   DASHBOARD
========================================================= */

function renderDashboard() {
    const totalVehicles = vehicles.length;
    const totalDrivers = drivers.length;
    const totalTrips = trips.length;

    const activeTrips = trips.filter(trip => {
        const status = normalizeFilterStatus(trip.status);

        return status === "ongoing" ||
            status === "in progress";
    }).length;

    const availableDrivers = drivers.filter(driver =>
        normalizeFilterStatus(driver.status) === "available"
    ).length;

    const availableVehicles = vehicles.filter(vehicle =>
        normalizeFilterStatus(vehicle.status) === "available"
    ).length;

    const maintenanceVehicles = vehicles.filter(vehicle =>
        normalizeFilterStatus(vehicle.status) === "maintenance"
    ).length;

    const completedTrips = trips.filter(trip =>
        normalizeFilterStatus(trip.status) === "completed"
    ).length;

    const pendingTrips = trips.filter(trip =>
        normalizeFilterStatus(trip.status) === "scheduled"
    ).length;

    updateElement("totalVehicles", totalVehicles);
    updateElement("totalDrivers", totalDrivers);
    updateElement("totalTrips", totalTrips);
    updateElement("activeTrips", activeTrips);
    updateElement("availableDrivers", availableDrivers);
    updateElement("availableVehicles", availableVehicles);
    updateElement("maintenanceVehicles", maintenanceVehicles);
    updateElement("completedTrips", completedTrips);
    updateElement("pendingTrips", pendingTrips);
}

/* =========================================================
   RECORD LOOKUP HELPERS
========================================================= */

function getVehicleById(id) {
    return vehicles.find(vehicle =>
        String(vehicle.vehicle_id ?? vehicle.id) === String(id)
    );
}

function getDriverById(id) {
    return drivers.find(driver =>
        String(driver.driver_id ?? driver.id) === String(id)
    );
}

function getTripById(id) {
    return trips.find(trip =>
        String(trip.trip_id ?? trip.id) === String(id)
    );
}

/* =========================================================
   RECENT TRIPS - DASHBOARD
========================================================= */

function renderRecentTrips() {
    const table = document.getElementById("recentTripsTable");

    if (!table) return;

    const recentTrips = [...trips]
        .sort((a, b) => {
            const dateA = new Date(
                a.start_date || a.trip_date || 0
            ).getTime();

            const dateB = new Date(
                b.start_date || b.trip_date || 0
            ).getTime();

            return dateB - dateA;
        })
        .slice(0, 5);

    if (recentTrips.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="7" class="empty-state">
                    No recent trips found
                </td>
            </tr>
        `;
        return;
    }

    table.innerHTML = recentTrips.map(trip => {
        const vehicle = getVehicleById(trip.vehicle_id);
        const driver = getDriverById(trip.driver_id);

        const vehicleNumber =
            trip.vehicle_number ||
            vehicle?.vehicle_number ||
            "-";

        const driverName =
            trip.driver_name ||
            driver?.name ||
            "-";

        return `
            <tr>
                <td>${escapeHTML(trip.trip_id ?? trip.id ?? "-")}</td>
                <td>${escapeHTML(vehicleNumber)}</td>
                <td>${escapeHTML(driverName)}</td>
                <td>${escapeHTML(trip.source || trip.origin || "-")}</td>
                <td>${escapeHTML(trip.destination || "-")}</td>
                <td>${formatDate(trip.start_date || trip.trip_date)}</td>
                <td>${statusBadge(trip.status)}</td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   RENDER VEHICLES
========================================================= */

function renderVehicles(filteredVehicles = vehicles) {
    const table = document.getElementById("vehiclesTable");

    if (!table) return;

    if (filteredVehicles.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="9" class="empty-state">
                    No vehicles found
                </td>
            </tr>
        `;
        return;
    }

    table.innerHTML = filteredVehicles.map(vehicle => {
        const id = vehicle.vehicle_id ?? vehicle.id;
                return `
            <tr>
                <td>${escapeHTML(id)}</td>
                <td>${escapeHTML(vehicle.vehicle_number || "-")}</td>
                <td>${escapeHTML(vehicle.model || "-")}</td>
                <td>${escapeHTML(vehicle.vehicle_type || "-")}</td>
                <td>${escapeHTML(vehicle.capacity ?? "-")}</td>
                <td>
                    <strong>${formatCurrency(
                        getVehicleCostPerKm(vehicle)
                    )}</strong> / km
                </td>
                <td>${statusBadge(vehicle.status)}</td>
                <td>${formatDate(vehicle.next_service_date)}</td>
                <td>${actionButtons("vehicles", id)}</td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   RENDER DRIVERS
========================================================= */

function driverHasLicense(driver) {
    return Boolean(
        driver.has_license ||
        driver.license_data ||
        driver.license_file ||
        driver.license_file_name
    );
}

function renderDrivers(filteredDrivers = drivers) {
    const table = document.getElementById("driversTable");

    if (!table) return;

    if (filteredDrivers.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    No drivers found
                </td>
            </tr>
        `;
        return;
    }

    table.innerHTML = filteredDrivers.map(driver => {
        const id = driver.driver_id ?? driver.id;

        const hasLicense = driverHasLicense(driver);

        const licenseActions = hasLicense
            ? `
                <button
                    class="btn btn-sm btn-info"
                    data-action="view-license"
                    data-id="${escapeHTML(id)}">
                    View
                </button>

                <button
                    class="btn btn-sm btn-secondary"
                    data-action="upload-license"
                    data-id="${escapeHTML(id)}">
                    Replace
                </button>
            `
            : `
                <button
                    class="btn btn-sm btn-secondary"
                    data-action="upload-license"
                    data-id="${escapeHTML(id)}">
                    Upload
                </button>
            `;

        return `
            <tr>
                <td>${escapeHTML(id)}</td>
                <td>${escapeHTML(driver.name || "-")}</td>
                <td>${escapeHTML(driver.phone || "-")}</td>
                <td>${escapeHTML(driver.license_number || "-")}</td>
                <td>${formatDate(driver.license_expiry)}</td>
                <td>${statusBadge(driver.status)}</td>
                <td>${licenseActions}</td>
                <td>${actionButtons("drivers", id)}</td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   DRIVER LICENSE UPLOAD - BASE64
========================================================= */

function convertFileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.readAsDataURL(file);

        reader.onload = () => {
            resolve(reader.result);
        };

        reader.onerror = () => {
            reject(new Error("License file conversion failed"));
        };
    });
}

function uploadDriverLicense(driverId) {
    const driver = getDriverById(driverId);

    if (!driver) {
        showToast("Driver not found", "error");
        return;
    }

    const overlay = document.getElementById("licenseModalOverlay");
    const driverIdInput = document.getElementById("licenseDriverId");
    const driverName = document.getElementById("licenseDriverName");
    const fileInput = document.getElementById("licenseFile");
    const fileName = document.getElementById("licenseFileName");
    const status = document.getElementById("base64UploadStatus");
    const preview = document.getElementById("licensePreview");
    const existingSection = document.getElementById("existingLicenseSection");

    if (!overlay || !driverIdInput || !fileInput) {
        showToast("License modal elements not found", "error");
        return;
    }

    driverIdInput.value = driverId;

    if (driverName) {
        driverName.textContent = `Manage license for ${driver.name}`;
    }

    fileInput.value = "";

    if (fileName) {
        fileName.textContent = "Choose license file";
    }

    if (status) {
        status.textContent =
            "File will be converted to Base64 before upload.";
    }

    if (preview) {
        preview.innerHTML = "";
        preview.hidden = true;
    }

    if (existingSection) {
        existingSection.style.display =
            driverHasLicense(driver) ? "flex" : "none";
    }

    overlay.classList.add("active");
    overlay.style.display = "flex";
}

function closeLicenseModal() {
    const overlay = document.getElementById("licenseModalOverlay");

    if (overlay) {
        overlay.classList.remove("active");
        overlay.style.display = "none";
    }

    const form = document.getElementById("licenseUploadForm");

    if (form) {
        form.reset();
    }

    const preview = document.getElementById("licensePreview");

    if (preview) {
        preview.innerHTML = "";
        preview.hidden = true;
    }

    const fileName = document.getElementById("licenseFileName");

    if (fileName) {
        fileName.textContent = "Choose license file";
    }
}

function previewLicenseFile(file) {
    const fileName = document.getElementById("licenseFileName");
    const preview = document.getElementById("licensePreview");
    const status = document.getElementById("base64UploadStatus");

    if (fileName) {
        fileName.textContent = file.name;
    }

    if (status) {
        status.textContent =
            "Selected file is ready for Base64 conversion.";
    }

    if (!preview) return;

    preview.innerHTML = "";
    preview.hidden = false;

    if (file.type.startsWith("image/")) {
        const image = document.createElement("img");

        image.src = URL.createObjectURL(file);
        image.alt = "Selected license preview";
        image.style.maxWidth = "100%";
        image.style.maxHeight = "180px";

        preview.appendChild(image);
    } else {
        preview.textContent = `Selected PDF: ${file.name}`;
    }
}

async function handleLicenseUpload(event) {
    event.preventDefault();

    const driverId =
        document.getElementById("licenseDriverId")?.value;

    const fileInput = document.getElementById("licenseFile");
    const uploadButton = document.getElementById("licenseUploadBtn");
    const status = document.getElementById("base64UploadStatus");

    const file = fileInput?.files?.[0];

    if (!driverId) {
        showToast("Driver ID is missing", "error");
        return;
    }

    if (!file) {
        showToast("Please select a license file", "error");
        return;
    }
        const allowedTypes = [
        "application/pdf",
        "image/jpeg",
        "image/png"
    ];

    if (!allowedTypes.includes(file.type)) {
        showToast("Only PDF, JPG, JPEG and PNG are allowed", "error");
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showToast("License file must be 5 MB or smaller", "error");
        return;
    }

    try {
        if (uploadButton) {
            uploadButton.disabled = true;
            uploadButton.innerHTML =
                '<i class="fa-solid fa-spinner fa-spin"></i> Converting...';
        }

        if (status) {
            status.textContent = "Converting license to Base64...";
        }

        const base64Data = await convertFileToBase64(file);

        if (status) {
            status.textContent = "Uploading Base64 license...";
        }

        if (uploadButton) {
            uploadButton.innerHTML =
                '<i class="fa-solid fa-spinner fa-spin"></i> Uploading...';
        }

        const result = await apiRequest(
            `/drivers/${encodeURIComponent(driverId)}/license`,
            {
                method: "POST",
                body: JSON.stringify({
                    license: base64Data,
                    fileName: file.name,
                    fileType: file.type
                })
            }
        );

        showToast(result.message || "License uploaded successfully");

        await loadDrivers();

        renderDrivers();
        renderDashboard();
        FleetNotifications.render();

        closeLicenseModal();

    } catch (error) {
        console.error("Base64 license upload error:", error);

        showToast(error.message || "License upload failed", "error");

        if (status) {
            status.textContent = error.message;
        }

    } finally {
        if (uploadButton) {
            uploadButton.disabled = false;
            uploadButton.innerHTML =
                '<i class="fa-solid fa-upload"></i> Upload License';
        }
    }
}

/* =========================================================
   VIEW BASE64 LICENSE
========================================================= */

async function viewDriverLicense(driverId) {
    const previewWindow = window.open("about:blank", "_blank");

    try {
        const result = await apiRequest(
            `/drivers/${encodeURIComponent(driverId)}/license`
        );

        const license = result.license || result.data || result;

        const base64Data = license.license_data;
        const fileType = license.license_file_type;
        const fileName = license.license_file_name || "driver-license";

        if (!base64Data || !fileType) {
            throw new Error("License document not found");
        }

        const allowedTypes = [
            "application/pdf",
            "image/jpeg",
            "image/png"
        ];

        if (!allowedTypes.includes(fileType)) {
            throw new Error("Unsupported license document type");
        }

        const cleanBase64 = base64Data.replace(
            /^data:[^;]+;base64,/,
            ""
        );

        const binaryString = atob(cleanBase64);
        const bytes = new Uint8Array(binaryString.length);

        for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }

        const blob = new Blob([bytes], {
            type: fileType
        });

        const fileUrl = URL.createObjectURL(blob);

        if (previewWindow) {
            previewWindow.location.href = fileUrl;
        } else {
            const link = document.createElement("a");

            link.href = fileUrl;
            link.download = fileName;
            link.click();
        }

        setTimeout(() => {
            URL.revokeObjectURL(fileUrl);
        }, 60000);

    } catch (error) {
        if (previewWindow) {
            previewWindow.close();
        }

        console.error("View license error:", error);
        showToast(error.message || "Unable to view license", "error");
    }
}

/* =========================================================
   RENDER TRIPS
========================================================= */

function renderTrips(filteredTrips = trips) {
    const table = document.getElementById("tripsTable");

    if (!table) return;

    if (filteredTrips.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="13" class="empty-state">
                    No trips found
                </td>
            </tr>
        `;
        return;
    }

    table.innerHTML = filteredTrips.map(trip => {
        const vehicle = getVehicleById(trip.vehicle_id);
        const driver = getDriverById(trip.driver_id);

        const vehicleNumber =
            trip.vehicle_number ||
            vehicle?.vehicle_number ||
            "-";

        const driverName =
            trip.driver_name ||
            driver?.name ||
            "-";

        const costPerKm = Number(
            trip.cost_per_km ??
            getVehicleCostPerKm(vehicle) ??
            getDefaultCostPerKm(
                vehicle?.vehicle_type || trip.vehicle_type
            )
        );

        const distance = Number(trip.distance_km || 0);

        const tripCost =
            trip.trip_cost !== undefined &&
            trip.trip_cost !== null &&
            trip.trip_cost !== ""
                ? Number(trip.trip_cost)
                : distance * costPerKm;

        const id = trip.trip_id ?? trip.id;

        return `
            <tr>
                <td>${escapeHTML(id ?? "-")}</td>
                <td>${escapeHTML(vehicleNumber)}</td>
                <td>${escapeHTML(driverName)}</td>
                <td>${escapeHTML(trip.source || trip.origin || "-")}</td>
                <td>${escapeHTML(trip.destination || "-")}</td>
                <td>${formatDate(trip.start_date || trip.trip_date)}</td>
                <td>${formatDate(trip.end_date)}</td>
                <td>${formatNumber(distance)} km</td>
                <td>${formatNumber(trip.fuel_used)}</td>
                <td>${formatNumber(trip.mileage_kmpl)}</td>
                <td><strong>${formatCurrency(tripCost)}</strong></td>
                <td>${statusBadge(trip.status)}</td>
                <td>${actionButtons("trips", id)}</td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   CRUD ACTION BUTTONS
========================================================= */

function actionButtons(entity, id) {
    return `
        <div class="action-buttons">
            <button
                class="btn btn-sm btn-primary"
                data-action="edit"
                data-entity="${escapeHTML(entity)}"
                data-id="${escapeHTML(id)}">
                Edit
            </button>

            <button
                class="btn btn-sm btn-danger"
                data-action="delete"
                data-entity="${escapeHTML(entity)}"
                data-id="${escapeHTML(id)}">
                Delete
            </button>
        </div>
    `;
}
       /* =========================================================
   FORM FIELD CONFIGURATION
========================================================= */

const fieldConfigs = {
    vehicles: [
        {
            name: "vehicle_number",
            label: "Vehicle Number",
            type: "text",
            required: true
        },
        {
            name: "model",
            label: "Model",
            type: "text",
            required: true
        },
        {
            name: "vehicle_type",
            label: "Vehicle Type",
            type: "text",
            required: true
        },
        {
            name: "capacity",
            label: "Capacity",
            type: "number",
            required: true,
            min: 0
        },
        {
            name: "cost_per_km",
            label: "Cost per KM (₹)",
            type: "number",
            required: true,
            min: 0,
            step: "0.01"
        },
        {
            name: "status",
            label: "Status",
            type: "select",
            required: true,
            options: [
                "Available",
                "On Trip",
                "Maintenance"
            ]
        },
        {
            name: "next_service_date",
            label: "Next Service Date",
            type: "date"
        },
        {
            name: "insurance_expiry",
            label: "Insurance Expiry",
            type: "date"
        },
        {
            name: "fc_expiry",
            label: "FC Expiry",
            type: "date"
        },
        {
            name: "permit_expiry",
            label: "Permit Expiry",
            type: "date"
        }
    ],

    drivers: [
        {
            name: "name",
            label: "Driver Name",
            type: "text",
            required: true
        },
        {
            name: "phone",
            label: "Phone Number",
            type: "tel",
            required: true
        },
        {
            name: "license_number",
            label: "License Number",
            type: "text",
            required: true
        },
        {
            name: "license_expiry",
            label: "License Expiry",
            type: "date",
            required: true
        },
        {
            name: "status",
            label: "Status",
            type: "select",
            required: true,
            options: [
                "Available",
                "On Trip",
                "Inactive"
            ]
        }
    ],

    trips: [
        {
            name: "vehicle_id",
            label: "Vehicle",
            type: "select",
            required: true
        },
        {
            name: "driver_id",
            label: "Driver",
            type: "select",
            required: true
        },
        {
            name: "source",
            label: "Source",
            type: "text",
            required: true
        },
        {
            name: "destination",
            label: "Destination",
            type: "text",
            required: true
        },
        {
            name: "start_date",
            label: "Start Date",
            type: "date",
            required: true
        },
        {
            name: "end_date",
            label: "End Date",
            type: "date"
        },
        {
            name: "distance_km",
            label: "Distance (KM)",
            type: "number",
            required: true,
            min: 0,
            step: "0.01"
        },
        {
            name: "fuel_used",
            label: "Fuel Used (Litres)",
            type: "number",
            min: 0,
            step: "0.01"
        },
        {
            name: "status",
            label: "Status",
            type: "select",
            required: true,
            options: [
                "Scheduled",
                "Ongoing",
                "Completed",
                "Cancelled"
            ]
        }
    ]
};

/* =========================================================
   CREATE FORM FIELD
========================================================= */

function createFormField(field, record = {}) {
    let value = record[field.name] ?? "";

    if (field.type === "date" && value) {
        value = String(value).split("T")[0];
    }

    const required = field.required ? "required" : "";

    const min = field.min !== undefined
        ? `min="${field.min}"`
        : "";

    const step = field.step !== undefined
        ? `step="${field.step}"`
        : "";

    if (field.type === "select") {
        let options = field.options || [];

        if (field.name === "vehicle_id") {
            options = vehicles.map(vehicle => ({
                value: vehicle.vehicle_id ?? vehicle.id,
                label: `${vehicle.vehicle_number} | ${
                    vehicle.vehicle_type
                } | ${formatCurrency(
                    getVehicleCostPerKm(vehicle)
                )}/km | ${vehicle.status}`
            }));
        }

        if (field.name === "driver_id") {
            options = drivers.map(driver => ({
                value: driver.driver_id ?? driver.id,
                label: `${driver.name} | ${driver.status}`
            }));
        }

        const optionHTML = options.map(option => {
            const optionValue =
                typeof option === "object"
                    ? option.value
                    : option;

            const optionLabel =
                typeof option === "object"
                    ? option.label
                    : option;

            const selected =
                String(value) === String(optionValue)
                    ? "selected"
                    : "";

            return `
                <option value="${escapeHTML(optionValue)}" ${selected}>
                    ${escapeHTML(optionLabel)}
                </option>
            `;
        }).join("");

        return `
            <div class="form-group">
                <label for="${escapeHTML(field.name)}">
                    ${escapeHTML(field.label)}
                </label>

                <select                     id="${escapeHTML(field.name)}"
                    name="${escapeHTML(field.name)}"
                    ${required}>

                    <option value="">
                        Select ${escapeHTML(field.label)}
                    </option>

                    ${optionHTML}
                </select>
            </div>
        `;
    }

    return `
        <div class="form-group">
            <label for="${escapeHTML(field.name)}">
                ${escapeHTML(field.label)}
            </label>

            <input
                type="${escapeHTML(field.type)}"
                id="${escapeHTML(field.name)}"
                name="${escapeHTML(field.name)}"
                value="${escapeHTML(value)}"
                ${required}
                ${min}
                ${step}>
        </div>
    `;
}

/* =========================================================
   TRIP COST PREVIEW
========================================================= */

function updateTripCostPreview() {
    const vehicleInput = document.querySelector(
        '#modalFields [name="vehicle_id"]'
    );

    const distanceInput = document.querySelector(
        '#modalFields [name="distance_km"]'
    );

    const costDisplay = document.getElementById("tripCostPreview");

    if (!vehicleInput || !distanceInput || !costDisplay) {
        return;
    }

    const selectedVehicle = getVehicleById(vehicleInput.value);
    const distance = Number(distanceInput.value || 0);

    if (
        !selectedVehicle ||
        !Number.isFinite(distance) ||
        distance <= 0
    ) {
        costDisplay.innerHTML = `
            <div>Vehicle: <strong>-</strong></div>
            <div>Cost per KM: <strong>₹0.00</strong></div>
            <div>Distance: <strong>0 km</strong></div>
            <strong>Estimated Trip Cost: ₹0.00</strong>
        `;
        return;
    }

    const costPerKm = getVehicleCostPerKm(selectedVehicle);
    const totalCost = distance * costPerKm;

    costDisplay.innerHTML = `
        <div>
            Vehicle:
            <strong>${escapeHTML(selectedVehicle.vehicle_number)}</strong>
        </div>

        <div>
            Cost per KM:
            <strong>${formatCurrency(costPerKm)}</strong>
        </div>

        <div>
            Distance:
            <strong>${formatNumber(distance)} km</strong>
        </div>

        <strong>
            Estimated Trip Cost:
            ${formatCurrency(totalCost)}
        </strong>
    `;
}

/* =========================================================
   OPEN MODAL
========================================================= */

function openModal(entity, record = null) {
    if (!fieldConfigs[entity]) {
        console.error("Invalid entity:", entity);
        return;
    }

    currentEntity = entity;

    const idKey = `${entity.slice(0, -1)}_id`;

    currentRecordId = record
        ? record[idKey] ?? record.id
        : null;

    const overlay = document.getElementById("modalOverlay");
    const title = document.getElementById("modalTitle");
    const fieldsContainer = document.getElementById("modalFields");

    if (!overlay || !title || !fieldsContainer) {
        console.error("Modal elements not found");
        showToast("Modal HTML elements not found", "error");
        return;
    }

    title.textContent = record
        ? `Edit ${entity.slice(0, -1)}`
        : `Add ${entity.slice(0, -1)}`;

    fieldsContainer.innerHTML = fieldConfigs[entity]
        .map(field => createFormField(field, record || {}))
        .join("");

    if (entity === "vehicles") {
        const vehicleTypeInput = fieldsContainer.querySelector(
            '[name="vehicle_type"]'
        );

        const costInput = fieldsContainer.querySelector(
            '[name="cost_per_km"]'
        );

        vehicleTypeInput?.addEventListener("input", () => {
            if (costInput && !record) {
                costInput.value = getDefaultCostPerKm(
                    vehicleTypeInput.value
                );
            }
        });

        if (!record && vehicleTypeInput && costInput) {
            costInput.value = getDefaultCostPerKm(
                vehicleTypeInput.value
            );
        }
    }

    if (entity === "trips") {
        const costPreview = document.createElement("div");

        costPreview.id = "tripCostPreview";
        costPreview.className = "trip-cost-preview";

        costPreview.innerHTML = `
            <div>Vehicle: -</div>
            <div>Cost per KM: ₹0.00</div>
            <div>Distance: 0 km</div>
            <strong>Estimated Trip Cost: ₹0.00</strong>
        `;

        fieldsContainer.appendChild(costPreview);

        fieldsContainer.querySelector(
            '[name="vehicle_id"]'
        )?.addEventListener("change", updateTripCostPreview);

        fieldsContainer.querySelector(
            '[name="distance_km"]'
        )?.addEventListener("input", updateTripCostPreview);

        updateTripCostPreview();
    }

    overlay.classList.add("active");
    overlay.style.display = "flex";
}

/* =========================================================
   CLOSE MODAL
========================================================= */

function closeModal() {
    const overlay = document.getElementById("modalOverlay");

    if (overlay) {
        overlay.classList.remove("active");
        overlay.style.display = "none";
    }

    currentEntity = "";
    currentRecordId = null;
}

/* =========================================================
   SAVE RECORD
========================================================= */

async function saveRecord(event) {
    event.preventDefault();

    const form = document.getElementById("recordForm");

    if (!form) return;

    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    [
        "capacity",
        "vehicle_id",
        "driver_id",
        "distance_km",
        "fuel_used",
        "cost_per_km"
    ].forEach(key => {
        if (data[key] !== undefined && data[key] !== "") {
            data[key] = Number(data[key]);
        }
    });

    if (currentEntity === "vehicles") {
        if (
            data.cost_per_km === undefined ||
            data.cost_per_km === ""
        ) {
            data.cost_per_km = getDefaultCostPerKm(
                data.vehicle_type
            );
        }

        data.cost_per_km = Number(data.cost_per_km);
    }

    if (currentEntity === "trips") {
        const distance = Number(data.distance_km || 0);
        const fuel = Number(data.fuel_used || 0);

        data.mileage_kmpl = fuel > 0
            ? Number((distance / fuel).toFixed(2))
            : 0;

        const selectedVehicle = getVehicleById(data.vehicle_id);
                   if (selectedVehicle) {
            const costPerKm = getVehicleCostPerKm(selectedVehicle);

            data.cost_per_km = costPerKm;

            data.trip_cost = Number(
                (distance * costPerKm).toFixed(2)
            );
        } else {
            data.cost_per_km = 0;
            data.trip_cost = 0;
        }
    }

    const entityEndpoint = `/${currentEntity}`;
    const isEditing = currentRecordId !== null;

    const endpoint = isEditing
        ? `${entityEndpoint}/${encodeURIComponent(currentRecordId)}`
        : entityEndpoint;

    const method = isEditing ? "PUT" : "POST";

    try {
        await apiRequest(endpoint, {
            method,
            body: JSON.stringify(data)
        });

        showToast(
            `${currentEntity.slice(0, -1)} ${
                isEditing ? "updated" : "added"
            } successfully`
        );

        closeModal();

        await refreshData();

    } catch (error) {
        console.error("Save error:", error);
        showToast(error.message, "error");
    }
}

/* =========================================================
   DELETE RECORD
========================================================= */

async function deleteRecord(entity, id) {
    const confirmed = confirm(
        `Are you sure you want to delete this ${entity.slice(0, -1)}?`
    );

    if (!confirmed) return;

    try {
        await apiRequest(
            `/${entity}/${encodeURIComponent(id)}`,
            { method: "DELETE" }
        );

        showToast(`${entity.slice(0, -1)} deleted successfully`);

        await refreshData();

    } catch (error) {
        console.error("Delete error:", error);
        showToast(error.message, "error");
    }
}

/* =========================================================
   STATUS FILTER INITIALIZATION
========================================================= */

function initializeStatusFilters() {
    const filterIds = [
        "vehicleStatusFilter",
        "driverStatusFilter",
        "tripStatusFilter"
    ];

    filterIds.forEach(id => {
        const filter = document.getElementById(id);

        if (!filter) return;

        let allOption = Array.from(filter.options).find(option =>
            ["all", "all statuses"].includes(
                normalizeFilterStatus(option.value)
            )
        );

        if (!allOption) {
            allOption = document.createElement("option");
            allOption.value = "all";
            allOption.textContent = "All Statuses";

            filter.insertBefore(allOption, filter.firstChild);
        }

        filter.value = allOption.value;
    });
}

/* =========================================================
   VEHICLE SEARCH + STATUS FILTER
========================================================= */

function searchVehicles(searchValue) {
    const searchInput = document.getElementById("vehicleSearch");
    const statusFilter = document.getElementById("vehicleStatusFilter");

    const search = (
        searchValue ?? searchInput?.value ?? ""
    ).toLowerCase().trim();

    const dropdownStatus = normalizeFilterStatus(
        statusFilter?.value || "all"
    );

    const selectedStatus =
        dropdownStatus === "all" ||
        dropdownStatus === "all statuses" ||
        dropdownStatus === ""
            ? urlVehicleStatus
            : dropdownStatus;

    const filteredVehicles = vehicles.filter(vehicle => {
        const vehicleStatus = normalizeFilterStatus(vehicle.status);

        const matchesStatus =
            !selectedStatus ||
            selectedStatus === "all" ||
            selectedStatus === "all statuses" ||
            vehicleStatus === selectedStatus;

        const searchableText = [
            vehicle.vehicle_id,
            vehicle.id,
            vehicle.vehicle_number,
            vehicle.model,
            vehicle.vehicle_type,
            vehicle.capacity,
            vehicle.status
        ]
            .filter(value => value !== null && value !== undefined)
            .join(" ")
            .toLowerCase();

        return matchesStatus && searchableText.includes(search);
    });

    renderVehicles(filteredVehicles);
}

/* =========================================================
   DRIVER SEARCH + STATUS FILTER
========================================================= */

function searchDrivers(searchValue) {
    const searchInput = document.getElementById("driverSearch");
    const statusFilter = document.getElementById("driverStatusFilter");

    const search = (
        searchValue ?? searchInput?.value ?? ""
    ).toLowerCase().trim();

    const dropdownStatus = normalizeFilterStatus(
        statusFilter?.value || "all"
    );

    const selectedStatus =
        dropdownStatus === "all" ||
        dropdownStatus === "all statuses" ||
        dropdownStatus === ""
            ? urlDriverStatus
            : dropdownStatus;

    const filteredDrivers = drivers.filter(driver => {
        const driverStatus = normalizeFilterStatus(driver.status);

        const matchesStatus =
            !selectedStatus ||
            selectedStatus === "all" ||
            selectedStatus === "all statuses" ||
            driverStatus === selectedStatus;

        const searchableText = [
            driver.driver_id,
            driver.id,
            driver.name,
            driver.phone,
            driver.license_number,
            driver.status
        ]
            .filter(value => value !== null && value !== undefined)
            .join(" ")
            .toLowerCase();

        return matchesStatus && searchableText.includes(search);
    });

    renderDrivers(filteredDrivers);
}

/* =========================================================
   TRIP SEARCH + STATUS FILTER
========================================================= */

function applyTripFilters() {
    const searchInput = document.getElementById("tripSearch");
    const statusFilter = document.getElementById("tripStatusFilter");

    const searchText = (searchInput?.value || "")
        .toLowerCase()
        .trim();

    const dropdownStatus = normalizeFilterStatus(
        statusFilter?.value || "all"
    );

    const selectedStatus =
        dropdownStatus === "all" ||
        dropdownStatus === "all statuses" ||
        dropdownStatus === ""
            ? urlTripStatus
            : dropdownStatus;

    const filteredTrips = trips.filter(trip => {
        const tripStatus = normalizeFilterStatus(trip.status);

        const matchesStatus =
            !selectedStatus ||
            selectedStatus === "all" ||
            selectedStatus === "all statuses" ||
            tripStatus === selectedStatus;

        const vehicle = getVehicleById(trip.vehicle_id);
        const driver = getDriverById(trip.driver_id);

        const searchableText = [
            trip.trip_id,
            trip.id,
            trip.vehicle_number,
            vehicle?.vehicle_number,
            trip.driver_name,
            driver?.name,
            trip.source,
                         trip.origin,
            trip.destination,
            trip.status
        ]
            .filter(value => value !== undefined && value !== null)
            .join(" ")
            .toLowerCase();

        return matchesStatus && searchableText.includes(searchText);
    });

    renderTrips(filteredTrips);
}

function searchTrips(searchValue = "") {
    const searchInput = document.getElementById("tripSearch");

    if (searchInput) {
        searchInput.value = searchValue;
    }

    applyTripFilters();
}

/* =========================================================
   STATUS FILTERS FROM URL
========================================================= */

function initializeVehicleStatusFromURL() {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("status");

    const filter = document.getElementById("vehicleStatusFilter");

    if (!status || !filter) return;

    urlVehicleStatus = normalizeFilterStatus(status);

    const matchingOption = Array.from(filter.options).find(option =>
        normalizeFilterStatus(option.value) === urlVehicleStatus
    );

    if (matchingOption) {
        filter.value = matchingOption.value;
    }
}

function initializeDriverStatusFromURL() {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("status");

    const filter = document.getElementById("driverStatusFilter");

    if (!status || !filter) return;

    urlDriverStatus = normalizeFilterStatus(status);

    const matchingOption = Array.from(filter.options).find(option =>
        normalizeFilterStatus(option.value) === urlDriverStatus
    );

    if (matchingOption) {
        filter.value = matchingOption.value;
    }
}

function initializeTripStatusFromURL() {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("status");

    const filter = document.getElementById("tripStatusFilter");

    if (!status || !filter) return;

    urlTripStatus = normalizeFilterStatus(status);

    const matchingOption = Array.from(filter.options).find(option =>
        normalizeFilterStatus(option.value) === urlTripStatus
    );

    if (matchingOption) {
        filter.value = matchingOption.value;
    }
}

/* =========================================================
   EVENT DELEGATION - CRUD AND LICENSE
========================================================= */

document.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const action = button.dataset.action;
    const entity = button.dataset.entity;
    const id = button.dataset.id;

    if (action === "edit") {
        let record;

        if (entity === "vehicles") {
            record = getVehicleById(id);
        }

        if (entity === "drivers") {
            record = getDriverById(id);
        }

        if (entity === "trips") {
            record = getTripById(id);
        }

        if (record) {
            openModal(entity, record);
        }
    }

    if (action === "delete") {
        deleteRecord(entity, id);
    }

    if (action === "upload-license") {
        uploadDriverLicense(id);
    }

    if (action === "view-license") {
        viewDriverLicense(id);
    }
});

/* =========================================================
   FORM SUBMISSION EVENTS
========================================================= */

document.addEventListener("submit", event => {
    if (event.target.id === "recordForm") {
        saveRecord(event);
    }

    if (event.target.id === "licenseUploadForm") {
        handleLicenseUpload(event);
    }
});

/* =========================================================
   LICENSE FILE SELECTION
========================================================= */

document.addEventListener("change", event => {
    if (event.target.id === "licenseFile") {
        const file = event.target.files?.[0];

        if (file) {
            previewLicenseFile(file);
        }
    }
});

/* =========================================================
   LICENSE MODAL EVENTS
========================================================= */

document.addEventListener("click", event => {
    if (
        event.target.closest("[data-close-license-modal]") ||
        event.target.id === "licenseModalOverlay"
    ) {
        closeLicenseModal();
        return;
    }

    if (event.target.closest("#viewLicenseBtn")) {
        const driverId = document.getElementById(
            "licenseDriverId"
        )?.value;

        if (driverId) {
            viewDriverLicense(driverId);
        }
    }
});

/* =========================================================
   MAIN MODAL CLOSE EVENTS
========================================================= */

document.addEventListener("click", event => {
    if (event.target.id === "modalOverlay") {
        closeModal();
    }

    if (event.target.closest("#closeModal")) {
        closeModal();
    }

    if (event.target.closest("#cancelModal")) {
        closeModal();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeModal();
        closeLicenseModal();
    }
});

/* =========================================================
   SEARCH INPUT EVENTS
========================================================= */

document.addEventListener("input", event => {
    const input = event.target;

    if (input.id === "vehicleSearch") {
        searchVehicles(input.value);
    }

    if (input.id === "driverSearch") {
        searchDrivers(input.value);
    }

    if (input.id === "tripSearch") {
        applyTripFilters();
    }
});

/* =========================================================
   STATUS DROPDOWN EVENTS
========================================================= */

document.addEventListener("change", event => {
    const filterId = event.target.id;

    if (filterId === "vehicleStatusFilter") {
        urlVehicleStatus = "";
        searchVehicles();
    }

    if (filterId === "driverStatusFilter") {
        urlDriverStatus = "";
        searchDrivers();
    }

    if (filterId === "tripStatusFilter") {
        urlTripStatus = "";
        applyTripFilters();
    }
});
   /* =========================================================
   SIDEBAR NAVIGATION
========================================================= */

function initializeSidebar() {
    const menuToggle =
        document.getElementById("menuBtn") ||
        document.getElementById("menuToggle");

    const sidebar = document.getElementById("sidebar");
    const sidebarOverlay = document.getElementById("sidebarOverlay");

    if (menuToggle && sidebar) {
        menuToggle.addEventListener("click", () => {
            sidebar.classList.toggle("active");
            sidebarOverlay?.classList.toggle("active");
        });
    }

    if (sidebarOverlay) {
        sidebarOverlay.addEventListener("click", () => {
            sidebar?.classList.remove("active");
            sidebarOverlay.classList.remove("active");
        });
    }

    document.querySelectorAll(".sidebar a").forEach(link => {
        link.addEventListener("click", () => {
            document.querySelectorAll(".sidebar a")
                .forEach(item => item.classList.remove("active"));

            link.classList.add("active");

            sidebar?.classList.remove("active");
            sidebarOverlay?.classList.remove("active");
        });
    });
}

/* =========================================================
   REFRESH BUTTON
========================================================= */

function initializeRefreshButton() {
    const refreshButton = document.getElementById("refreshBtn");

    if (refreshButton) {
        refreshButton.addEventListener("click", refreshData);
    }
}

/* =========================================================
   FLEET NOTIFICATIONS
========================================================= */

const FleetNotifications = {
    readKey: "fleettrack_read_notifications",
    dismissedKey: "fleettrack_dismissed_notifications",

    getReadNotifications() {
        try {
            return JSON.parse(
                localStorage.getItem(this.readKey) || "[]"
            );
        } catch {
            return [];
        }
    },

    getDismissedNotifications() {
        try {
            return JSON.parse(
                localStorage.getItem(this.dismissedKey) || "[]"
            );
        } catch {
            return [];
        }
    },

    saveReadNotifications(items) {
        localStorage.setItem(
            this.readKey,
            JSON.stringify(items)
        );
    },

    saveDismissedNotifications(items) {
        localStorage.setItem(
            this.dismissedKey,
            JSON.stringify(items)
        );
    },

    generateNotifications() {
        const notifications = [];

        // Vehicle service reminders
        vehicles.forEach(vehicle => {
            if (vehicle.next_service_date) {
                const days = daysUntil(vehicle.next_service_date);

                if (days <= 7) {
                    notifications.push({
                        id: `service-${vehicle.vehicle_id ?? vehicle.id}`,
                        title: "Vehicle Service Reminder",
                        message: `${vehicle.vehicle_number} service ${
                            days <= 0
                                ? "is due now or overdue"
                                : `is due in ${days} day(s)`
                        }.`,
                        type: "service"
                    });
                }
            }

            // Vehicle expiry reminders
            [
                ["insurance_expiry", "Insurance"],
                ["fc_expiry", "FC"],
                ["permit_expiry", "Permit"]
            ].forEach(([field, label]) => {
                if (!vehicle[field]) return;

                const days = daysUntil(vehicle[field]);

                if (days <= 30) {
                    notifications.push({
                        id: `${field}-${vehicle.vehicle_id ?? vehicle.id}`,
                        title: `${label} Expiry Reminder`,
                        message: `${vehicle.vehicle_number} ${label} ${
                            days <= 0
                                ? "has expired or expires today"
                                : `expires in ${days} day(s)`
                        }.`,
                        type: "expiry"
                    });
                }
            });
        });

        // Driver license reminders
        drivers.forEach(driver => {
            if (!driver.license_expiry) return;

            const days = daysUntil(driver.license_expiry);

            if (days <= 30) {
                notifications.push({
                    id: `license-${driver.driver_id ?? driver.id}`,
                    title: "Driver License Reminder",
                    message: `${driver.name}'s license ${
                        days <= 0
                            ? "has expired or expires today"
                            : `expires in ${days} day(s)`
                    }.`,
                    type: "license"
                });
            }
        });

        // Overdue trip reminders
        const today = getToday();

        trips.forEach(trip => {
            const status = normalizeFilterStatus(trip.status);

            if (
                status === "completed" ||
                status === "cancelled"
            ) {
                return;
            }

            if (!trip.end_date) return;

            const endDate = String(trip.end_date).slice(0, 10);

            if (endDate < today) {
                notifications.push({
                    id: `overdue-trip-${trip.trip_id ?? trip.id}`,
                    title: "Overdue Trip Alert",
                    message: `Trip #${trip.trip_id ?? trip.id} from ${
                        trip.source || "-"
                    } to ${trip.destination || "-"} is overdue.`,
                    type: "trip"
                });
            }
        });

        return notifications;
    },

    getActiveNotifications() {
        const dismissed = this.getDismissedNotifications();

        return this.generateNotifications().filter(notification =>
            !dismissed.includes(notification.id)
        );
    },

    getUnreadCount() {
        const read = this.getReadNotifications();

        return this.getActiveNotifications().filter(notification =>
            !read.includes(notification.id)
        ).length;
    },

    markAsRead(id) {
        const read = this.getReadNotifications();

        if (!read.includes(id)) {
            read.push(id);
            this.saveReadNotifications(read);
        }

        this.render();
    },

    dismiss(id) {
        const dismissed = this.getDismissedNotifications();

        if (!dismissed.includes(id)) {
            dismissed.push(id);
            this.saveDismissedNotifications(dismissed);
        }
    },

    markAllAsRead() {
        const read = this.getReadNotifications();

        this.getActiveNotifications().forEach(notification => {
            if (!read.includes(notification.id)) {
                read.push(notification.id);
            }
        });

        this.saveReadNotifications(read);
        this.render();
    },

    clearAll() {
        const dismissed = this.getDismissedNotifications();

        this.getActiveNotifications().forEach(notification => {
            if (!dismissed.includes(notification.id)) {
                dismissed.push(notification.id);
            }
        });
                 this.saveDismissedNotifications(dismissed);
        this.render();
    },

    render() {
        const container =
            document.getElementById("notificationList") ||
            document.getElementById("notificationsList");

        const badge = document.getElementById("notificationBadge");

        if (!container) return;

        const notifications = this.getActiveNotifications();
        const unreadCount = this.getUnreadCount();

        if (badge) {
            badge.textContent = unreadCount;
            badge.style.display =
                unreadCount > 0 ? "inline-flex" : "none";
        }

        if (notifications.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    No notifications
                </div>
            `;
            return;
        }

        const read = this.getReadNotifications();

        container.innerHTML = notifications.map(notification => `
            <div
                class="notification-item ${
                    read.includes(notification.id) ? "read" : "unread"
                }"
                data-notification-id="${escapeHTML(notification.id)}">

                <div class="notification-content">
                    <strong>${escapeHTML(notification.title)}</strong>
                    <p>${escapeHTML(notification.message)}</p>
                </div>

                <button
                    data-notification-dismiss="${escapeHTML(notification.id)}"
                    class="btn btn-sm btn-secondary">
                    Dismiss
                </button>
            </div>
        `).join("");
    }
};

/* =========================================================
   NOTIFICATION EVENTS
========================================================= */

document.addEventListener("click", event => {
    const dismissButton = event.target.closest(
        "[data-notification-dismiss]"
    );

    if (dismissButton) {
        FleetNotifications.dismiss(
            dismissButton.dataset.notificationDismiss
        );

        FleetNotifications.render();
        return;
    }

    // Mark an individual notification as read
    const notificationItem = event.target.closest(
        "[data-notification-id]"
    );

    if (
        notificationItem &&
        !event.target.closest("[data-notification-dismiss]")
    ) {
        FleetNotifications.markAsRead(
            notificationItem.dataset.notificationId
        );
        return;
    }

    if (
        event.target.closest("#markAllReadBtn") ||
        event.target.closest("#markAllRead")
    ) {
        FleetNotifications.markAllAsRead();
        return;
    }

    if (
        event.target.closest("#clearNotificationsBtn") ||
        event.target.closest("#clearNotifications")
    ) {
        FleetNotifications.clearAll();
        return;
    }

    const bell = event.target.closest(
        "#notificationBell, #notificationBtn"
    );

    const panel = document.getElementById("notificationPanel");

    if (bell && panel) {
        event.stopPropagation();

        FleetNotifications.render();
        panel.classList.toggle("active");

        return;
    }

    if (panel && !panel.contains(event.target)) {
        panel.classList.remove("active");
    }
});

/* =========================================================
   DRIVER ATTENDANCE
========================================================= */

(() => {
    const ATTENDANCE_API = API_URL;

    let attendanceRecords = [];
    let attendanceDrivers = [];

    const $ = id => document.getElementById(id);

    /* -----------------------------------------
       ATTENDANCE API REQUEST
    ----------------------------------------- */

    async function attendanceRequest(endpoint, options = {}) {
        const response = await fetch(`${ATTENDANCE_API}${endpoint}`, {
            ...options,
            headers: {
                ...(options.body instanceof FormData
                    ? {}
                    : { "Content-Type": "application/json" }),
                ...options.headers
            }
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(
                result.message ||
                result.error ||
                `Request failed: ${response.status}`
            );
        }

        return result;
    }

    /* -----------------------------------------
       ATTENDANCE DATE
    ----------------------------------------- */

    function getTodayDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

    /* -----------------------------------------
       ATTENDANCE HTML ESCAPE
    ----------------------------------------- */

    function attendanceEscape(value) {
        return escapeHTML(value);
    }

    /* -----------------------------------------
       ATTENDANCE TOAST
    ----------------------------------------- */

    function attendanceToast(message, type = "success") {
        const toast = $("attendanceToast");

        if (!toast) {
            showToast(message, type);
            return;
        }

        toast.textContent = message;
        toast.className = `toast show ${type}`;

        setTimeout(() => {
            toast.className = "toast";
        }, 3000);
    }

    /* -----------------------------------------
       LOAD ATTENDANCE DRIVERS
    ----------------------------------------- */

    async function loadAttendanceDrivers() {
        const result = await attendanceRequest("/drivers");

        attendanceDrivers = extractRows(result, "drivers");

        const totalDrivers = $("totalDrivers");

        if (totalDrivers) {
            totalDrivers.textContent = attendanceDrivers.length;
        }

        const select = $("attendanceDriver");

        if (!select) return;

        const selectedValue = select.value;

        select.innerHTML = `
            <option value="">Select Driver</option>

            ${attendanceDrivers.map(driver => `
                <option value="${attendanceEscape(
                    driver.driver_id ?? driver.id
                )}">
                    ${attendanceEscape(driver.name)}
                </option>
            `).join("")}
        `;

        if (selectedValue) {
            select.value = selectedValue;
        }
    }

    
async function loadAttendance() {
    const tbody = $("attendanceTable");

    if (tbody) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    Loading attendance records...
                </td>
            </tr>
        `;
    }

    try {
        const result = await attendanceRequest("/attendance");

        console.log("Attendance API Response:", result);

        attendanceRecords = extractRows(result, "attendance");

        console.log("Extracted Attendance Records:", attendanceRecords);
        console.log("Total Attendance:", attendanceRecords.length);

        renderAttendance();
        renderAttendanceSummary();

    } catch (error) {
        console.error("Attendance loading error:", error);

        if (tbody) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-state">
                        Unable to load attendance records.
                    </td>
                </tr>
            `;
        }

        attendanceToast(error.message, "error");
    }
}
function getAttendanceDateValue(dateValue) {
    if (!dateValue) return "";

    const date = new Date(dateValue);

    if (isNaN(date.getTime())) return "";

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}
    /* -----------------------------------------
       RENDER ATTENDANCE SUMMARY
    ----------------------------------------- */
    function renderAttendanceSummary() {
        const selectedDate =
            $("attendanceDate")?.value || getTodayDate();

        const todaysRecords = attendanceRecords.filter(record => {
                return getAttendanceDateValue(record.attendance_date) === selectedDate;
;
        });

        updateElement("totalDrivers", attendanceDrivers.length);

        updateElement(
            "presentCount",
            todaysRecords.filter(record =>
                record.status === "Present"
            ).length
        );

        updateElement(
            "absentCount",
            todaysRecords.filter(record =>
                record.status === "Absent"
            ).length
        );

        updateElement(
            "leaveCount",
            todaysRecords.filter(record =>
                record.status === "Leave"
            ).length
        );
    }

    /* -----------------------------------------
       RENDER ATTENDANCE TABLE
    ----------------------------------------- */

    
function renderAttendance() {
    const tbody = $("attendanceTable");

    if (!tbody) return;

    const search = (
        $("attendanceSearch")?.value || ""
    ).toLowerCase().trim();

    const selectedDate = $("attendanceDate")?.value || "";
    const selectedStatus = $("attendanceStatusFilter")?.value || "";

    console.log("Selected Date:", selectedDate);
    console.log("All Attendance Records:", attendanceRecords);
    console.table(attendanceRecords.map(record => ({
    id: record.attendance_id,
    driverId: record.driver_id,
    rawDate: record.attendance_date,
    convertedDate: getAttendanceDateValue(record.attendance_date),
    selectedDate: selectedDate
})));

    const filteredRecords = attendanceRecords.filter(record => {
        const driverName = String(
            record.driver_name ||
            getAttendanceDriverName(record.driver_id) ||
            ""
        ).toLowerCase();

        const matchesSearch = driverName.includes(search);

       const recordDate = getAttendanceDateValue(record.attendance_date);

        const matchesDate =
            !selectedDate || recordDate === selectedDate;

        const matchesStatus =
            !selectedStatus || record.status === selectedStatus;

        return matchesSearch && matchesDate && matchesStatus;
    });

    console.log("Filtered Attendance Records:", filteredRecords);

    if (filteredRecords.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    No attendance records found
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filteredRecords.map(record => {
        const badgeClass = {
            Present: "success",
            Absent: "danger",
            Leave: "warning"
        }[record.status] || "secondary";

                const date = getAttendanceDateValue(record.attendance_date);

        return `
            <tr>
                <td>${attendanceEscape(record.attendance_id)}</td>
                <td>${attendanceEscape(
                    record.driver_name ||
                    getAttendanceDriverName(record.driver_id)
                )}</td>
                <td>${attendanceEscape(date)}</td>
                <td>${attendanceEscape(record.check_in || "-")}</td>
                <td>${attendanceEscape(record.check_out || "-")}</td>
                <td>
                    <span class="status-badge ${badgeClass}">
                        ${attendanceEscape(record.status)}
                    </span>
                </td>
                <td>${attendanceEscape(record.remarks || "-")}</td>
                <td>
                    <div class="action-buttons">
                        <button
                            class="btn btn-sm btn-primary"
                            data-attendance-action="edit"
                            data-id="${attendanceEscape(record.attendance_id)}">
                            Edit
                        </button>
                        <button
                            class="btn btn-sm btn-danger"
                            data-attendance-action="delete"
                            data-id="${attendanceEscape(record.attendance_id)}">
                            Delete
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}
    /* -----------------------------------------
       GET DRIVER NAME
    ----------------------------------------- */

    function getAttendanceDriverName(driverId) {
        const driver = attendanceDrivers.find(item =>
            String(item.driver_id ?? item.id) === String(driverId)
        );

        return driver?.name || "-";
    }

    /* -----------------------------------------
       OPEN ATTENDANCE MODAL
    ----------------------------------------- */

    function openAttendanceModal(record = null) {
    const form = $("attendanceForm");
    const overlay = $("attendanceModalOverlay");

    if (!form || !overlay) {
        attendanceToast("Attendance modal elements not found", "error");
        return;
    }

    form.reset();

    const attendanceId = $("attendanceId");

    attendanceId.value = record
        ? String(record.attendance_id)
        : "";

    $("attendanceModalTitle").textContent = record
        ? "Edit Attendance"
        : "Mark Attendance";

    $("attendanceDriver").value = record
        ? String(record.driver_id)
        : "";

    $("attendanceFormDate").value = record
        ? String(record.attendance_date).slice(0, 10)
        : getTodayDate();

    $("attendanceFormStatus").value =
        record?.status || "Present";

    $("checkIn").value = record?.check_in || "";
    $("checkOut").value = record?.check_out || "";

    $("attendanceRemarks").value = record?.remarks || "";

    console.log("Attendance Modal Mode:", {
        attendanceId: attendanceId.value,
        driverId: $("attendanceDriver").value,
        mode: attendanceId.value ? "EDIT" : "ADD"
    });

    overlay.classList.add("active");
    overlay.style.display = "flex";
}

    /* -----------------------------------------
       CLOSE ATTENDANCE MODAL
    ----------------------------------------- */

    function closeAttendanceModal() {
        const overlay = $("attendanceModalOverlay");

        if (overlay) {
            overlay.classList.remove("active");
            overlay.style.display = "none";
        }

        $("attendanceForm")?.reset();
    }

    /* -----------------------------------------
       SAVE ATTENDANCE
    ----------------------------------------- */

    async function saveAttendance(event) {
        event.preventDefault();

        const form = $("attendanceForm");
        const button = $("saveAttendanceBtn");
                const idInput = $("attendanceId");
        const driverInput = $("attendanceDriver");
        const dateInput = $("attendanceFormDate");
        const statusInput = $("attendanceFormStatus");
        const checkInInput = $("checkIn");
        const checkOutInput = $("checkOut");
        const remarksInput = $("attendanceRemarks");

        // Confirm that the expected attendance form fields exist.
        if (
            !form || !idInput || !driverInput || !dateInput ||
            !statusInput || !checkInInput || !checkOutInput || !remarksInput
        ) {
            attendanceToast("Attendance form fields are missing. Check the HTML field IDs.", "error");
            console.error("Attendance form is missing one or more required elements.");
            return;
        }

        // Run browser validation for required fields and input types.
        if (!form.reportValidity()) {
            return;
        }

        const id = idInput.value.trim();
        const driverId = Number(driverInput.value);
        const attendanceDate = dateInput.value;
        const attendanceStatus = statusInput.value;
        console.log("Attendance Save Mode:", {
    id,
    driverId,
    attendanceDate,
    method: id ? "PUT" : "POST"
});

        if (!Number.isInteger(driverId) || driverId <= 0) {
            attendanceToast("Please select a valid driver", "error");
            driverInput.focus();
            return;
        }

        if (!attendanceDate) {
            attendanceToast("Please select the attendance date", "error");
            dateInput.focus();
            return;
        }

        if (!["Present", "Absent", "Leave"].includes(attendanceStatus)) {
            attendanceToast("Please select a valid attendance status", "error");
            statusInput.focus();
            return;
        }

        const data = {
            driver_id: driverId,
            attendance_date: attendanceDate,
            status: attendanceStatus,
            check_in: checkInInput.value || null,
            check_out: checkOutInput.value || null,
            remarks: remarksInput.value.trim() || null
        };

        // Prevent a checkout time earlier than the check-in time.
        if (data.check_in && data.check_out && data.check_out < data.check_in) {
            attendanceToast("Check-out time cannot be earlier than check-in time", "error");
            checkOutInput.focus();
            return;
        }

        const originalButtonHTML = button
            ? button.innerHTML
            : "Save Attendance";

        if (button) {
            button.disabled = true;
            button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
        }

        try {
            const endpoint = id
                ? `/attendance/${encodeURIComponent(id)}`
                : "/attendance";

            const result = await attendanceRequest(endpoint, {
                method: id ? "PUT" : "POST",
                body: JSON.stringify(data)
            });

            attendanceToast(
                result.message || (id
                    ? "Attendance updated successfully"
                    : "Attendance marked successfully")
            );

            closeAttendanceModal();

            // Refresh the records and summary after a successful save.
            await loadAttendance();

        } catch (error) {
            console.error("Save attendance error:", error);
            attendanceToast(error.message || "Unable to save attendance", "error");
        } finally {
            if (button) {
                button.disabled = false;
                button.innerHTML = originalButtonHTML;
            }
        }
    }

    /* -----------------------------------------
       DELETE ATTENDANCE
    ----------------------------------------- */

    async function deleteAttendance(id) {
        if (!confirm(
            "Are you sure you want to delete this attendance record?"
        )) {
            return;
        }

        try {
            await attendanceRequest(
                `/attendance/${encodeURIComponent(id)}`,
                { method: "DELETE" }
            );

            attendanceToast("Attendance deleted successfully");

            await loadAttendance();

        } catch (error) {
            console.error("Delete attendance error:", error);
            attendanceToast(error.message, "error");
        }
    }

    /* -----------------------------------------
       INITIALIZE ATTENDANCE EVENTS
    ----------------------------------------- */

    function initializeAttendance() {
    const dateFilter = $("attendanceDate");

    if (dateFilter) {
        dateFilter.value =  getTodayDate();;
    }
        $("addAttendanceBtn")?.addEventListener("click", () => {
            openAttendanceModal();
        });

        $("closeAttendanceModal")?.addEventListener(
            "click",
            closeAttendanceModal
        );

        $("cancelAttendance")?.addEventListener(
            "click",
            closeAttendanceModal
        );

        $("attendanceModalOverlay")?.addEventListener(
            "click",
            event => {
                if (event.target.id === "attendanceModalOverlay") {
                    closeAttendanceModal();
                }
            }
        );

        $("attendanceForm")?.addEventListener(
            "submit",
            saveAttendance
        );

        $("refreshAttendance")?.addEventListener(
            "click",
            async () => {
                try {
                    await loadAttendanceDrivers();
                    await loadAttendance();
                } catch (error) {
                    attendanceToast(error.message, "error");
                }
            }
        );

        $("attendanceSearch")?.addEventListener(
            "input",
            renderAttendance
        );

        $("attendanceDate")?.addEventListener(
            "change",
            () => {
                renderAttendance();
                renderAttendanceSummary();
            }
        );

        $("attendanceStatusFilter")?.addEventListener(
            "change",
            renderAttendance
        );

        $("attendanceTable")?.addEventListener(
            "click",
            event => {
                const button = event.target.closest(
                    "[data-attendance-action]"
                );

                if (!button) return;

                const id = button.dataset.id;

                const record = attendanceRecords.find(item =>
                    String(item.attendance_id) === String(id)
                );

                if (!record) return;

                if (button.dataset.attendanceAction === "edit") {
                    openAttendanceModal(record);
                }

                if (button.dataset.attendanceAction === "delete") {
                    deleteAttendance(id);
                }
            }
        );
    }

    /* -----------------------------------------
       INITIALIZE ATTENDANCE PAGE
    ----------------------------------------- */

    async function startAttendancePage() {
        if (!$("attendanceTable")) return;

        initializeAttendance();

        try {
            await loadAttendanceDrivers();
            await loadAttendance();
        } catch (error) {
            console.error("Attendance initialization error:", error);
            attendanceToast(error.message || "Unable to initialize attendance", "error");
        }
    }

    // Works both for a normal script tag and for a dynamically loaded script.
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", startAttendancePage, { once: true });
    } else {
        startAttendancePage();
    }

})();

/* =========================================================
   INITIALIZE APPLICATION - PAGE SPECIFIC
========================================================= */

async function initializeApp() {

    initializeSidebar();

    // Attendance has its own initialization
    if (document.getElementById("attendanceTable")) {
        console.log("Attendance page initialized");
        return;
    }

    // GPS page has its own initialization
    if (document.getElementById("gpsMap")) {
        console.log("GPS page initialized");
        return;
    }

    // Initialize normal FleetTrack pages
    initializeRefreshButton();

    initializeStatusFilters();

    initializeVehicleStatusFromURL();
    initializeDriverStatusFromURL();
    initializeTripStatusFromURL();

    await refreshData();

    FleetNotifications.render();

    console.log("FleetTrack initialized successfully");
}

document.addEventListener("DOMContentLoaded", initializeApp);

document.addEventListener("DOMContentLoaded", () => {

    // ADD VEHICLE
    document.getElementById("addVehicleBtn")
        ?.addEventListener("click", () => {
            openModal("vehicles");
        });

    // ADD DRIVER
    document.getElementById("addDriverBtn")
        ?.addEventListener("click", () => {
            openModal("drivers");
        });

    // ADD TRIP
    document.getElementById("addTripBtn")
        ?.addEventListener("click", () => {
            openModal("trips");
        });

});
// ADMIN LOGOUT
const adminLogoutBtn = document.getElementById("adminLogoutBtn");

if (adminLogoutBtn) {
    adminLogoutBtn.addEventListener("click", () => {

        const confirmLogout = confirm(
            "Are you sure you want to logout?"
        );

        if (!confirmLogout) return;

        sessionStorage.removeItem("adminToken");
        sessionStorage.removeItem("adminInfo");
window.location.replace("login.html?type=admin");
    });
}