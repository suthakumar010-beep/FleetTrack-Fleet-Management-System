
"use strict";

/* =========================================
   FLEETTRACK GPS TRACKING
   API: http://localhost:3000/api/vehicle-locations
========================================= */

const GPS_API_URL = "http://localhost:3000/api/vehicle-locations";

let gpsVehicles = [];
let gpsMap = null;
let gpsMarkers = {};
let gpsMarkerLayer = null;


// =========================================
// HTML ESCAPE
// =========================================

function gpsEscapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });
}

// =========================================
// VALIDATE GPS COORDINATES
// =========================================

function hasGPSCoordinates(vehicle) {
    if (
        vehicle.latitude === null ||
        vehicle.latitude === undefined ||
        vehicle.latitude === "" ||
        vehicle.longitude === null ||
        vehicle.longitude === undefined ||
        vehicle.longitude === ""
    ) {
        return false;
    }

    const latitude = Number(vehicle.latitude);
    const longitude = Number(vehicle.longitude);

    return (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
    );
}
function initializeGPSMap() {
    if (gpsMap) return;

    const mapElement = document.getElementById("gpsMap");

    if (!mapElement) {
        console.error("GPS map container not found");
        return;
    }

    if (typeof L === "undefined") {
        console.error("Leaflet library is not loaded");
        return;
    }

    gpsMap = L.map(mapElement).setView(
        [11.9416, 79.8083],
        12
    );

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            maxZoom: 19,
            attribution: "&copy; OpenStreetMap contributors"
        }
    ).addTo(gpsMap);

    gpsMarkerLayer = L.layerGroup().addTo(gpsMap);

    setTimeout(() => {
        if (gpsMap) {
            gpsMap.invalidateSize();
        }
    }, 300);
}


// =========================================
// CUSTOM VEHICLE MARKER
// =========================================

function createGPSMarker(vehicle) {
    const status = String(vehicle.status || "").toLowerCase();

    const markerClass =
        status === "moving" ? "moving" : "stopped";

    const iconClass =
        status === "moving"
            ? "fa-truck-fast"
            : "fa-truck";

    const markerHTML = `
        <div class="gps-marker-wrapper">
            <div class="gps-marker-icon ${markerClass}">
                <i class="fa-solid ${iconClass}"></i>
            </div>

            <div class="gps-marker-label">
                ${gpsEscapeHTML(vehicle.vehicle_number)}
            </div>
        </div>
    `;

    return L.divIcon({
        html: markerHTML,
        className: "gps-custom-marker",
        iconSize: [90, 55],
        iconAnchor: [45, 20]
    });
}


// =========================================
// MAP POPUP
// =========================================

function createGPSPopup(vehicle) {
    return `
        <div class="gps-popup">

            <h3>
                ${gpsEscapeHTML(vehicle.vehicle_number)}
            </h3>

            <div class="gps-popup-row">
                <span>Vehicle</span>
                <strong>
                    ${gpsEscapeHTML(vehicle.vehicle_type)}
                </strong>
            </div>

            <div class="gps-popup-row">
                <span>Model</span>
                <strong>
                    ${gpsEscapeHTML(vehicle.model)}
                </strong>
            </div>

            <div class="gps-popup-row">
                <span>Speed</span>
                <strong>
                    ${Number(vehicle.speed).toFixed(1)} km/h
                </strong>
            </div>

            <div class="gps-popup-row">
                <span>Status</span>
                <strong>
                    ${gpsEscapeHTML(vehicle.status)}
                </strong>
            </div>

            <div class="gps-popup-row">
                <span>Latitude</span>
                <strong>
                    ${Number(vehicle.latitude).toFixed(6)}
                </strong>
            </div>

            <div class="gps-popup-row">
                <span>Longitude</span>
                <strong>
                    ${Number(vehicle.longitude).toFixed(6)}
                </strong>
            </div>

        </div>
    `;
}


function updateGPSStatistics() {
    const total = gpsVehicles.length;

    const moving = gpsVehicles.filter(vehicle =>
        String(vehicle.status || "").toLowerCase() === "moving"
    ).length;

    const stopped = gpsVehicles.filter(vehicle =>
        String(vehicle.status || "").toLowerCase() === "stopped"
    ).length;

    const tracked = gpsVehicles.filter(hasGPSCoordinates).length;

    const totalElement = document.getElementById("gpsTotalVehicles");
    const movingElement = document.getElementById("gpsMovingVehicles");
    const stoppedElement = document.getElementById("gpsStoppedVehicles");
    const trackedElement = document.getElementById("gpsTrackedVehicles");
    const countElement = document.getElementById("gpsVehicleCount");

    if (totalElement) totalElement.textContent = total;
    if (movingElement) movingElement.textContent = moving;
    if (stoppedElement) stoppedElement.textContent = stopped;
    if (trackedElement) trackedElement.textContent = tracked;

    if (countElement) {
        countElement.textContent = `${total} Vehicles`;
    }
}

// =========================================
// RENDER VEHICLE LIST
// =========================================
function renderGPSVehicleList(filteredVehicles = gpsVehicles) {
    const vehicleList = document.getElementById("gpsVehicleList");

    if (!vehicleList) return;

    if (filteredVehicles.length === 0) {
        vehicleList.innerHTML = `
            <div class="gps-empty-state">
                <i class="fa-solid fa-truck"></i>
                <p>No GPS vehicles found</p>
            </div>
        `;

        return;
    }

    vehicleList.innerHTML = filteredVehicles.map(vehicle => {
        const status = String(vehicle.status || "Stopped").toLowerCase();

        const statusClass = status === "moving"
            ? "moving"
            : "stopped";

        const speedValue = Number(vehicle.speed);
        const speed = Number.isFinite(speedValue) ? speedValue : 0;

        const location = hasGPSCoordinates(vehicle)
            ? `${Number(vehicle.latitude).toFixed(4)}, ${Number(vehicle.longitude).toFixed(4)}`
            : "Location unavailable";

        const vehicleId = vehicle.vehicle_id ?? vehicle.id ?? "";

        return `
            <div
                class="gps-vehicle-item"
                data-vehicle-id="${gpsEscapeHTML(vehicleId)}"
            >

                <div class="gps-vehicle-top">

                    <h4>
                        <i class="fa-solid fa-truck"></i>
                        ${gpsEscapeHTML(vehicle.vehicle_number || "Unknown Vehicle")}
                    </h4>

                    <span class="gps-status-badge ${statusClass}">
                        ${gpsEscapeHTML(vehicle.status || "Unknown")}
                    </span>

                </div>

                <div class="gps-vehicle-details">

                    <div class="gps-detail">
                        <span>Vehicle Type</span>
                        <strong>
                            ${gpsEscapeHTML(vehicle.vehicle_type || "N/A")}
                        </strong>
                    </div>

                    <div class="gps-detail">
                        <span>Model</span>
                        <strong>
                            ${gpsEscapeHTML(vehicle.model || "N/A")}
                        </strong>
                    </div>

                    <div class="gps-detail">
                        <span>Speed</span>
                        <strong>${speed.toFixed(1)} km/h</strong>
                    </div>

                    <div class="gps-detail">
                        <span>Location</span>
                        <strong>${location}</strong>
                    </div>

                </div>

                <div class="gps-vehicle-driver">
                    <i class="fa-solid fa-location-dot"></i>
                    ${hasGPSCoordinates(vehicle)
                        ? "GPS location available"
                        : "GPS location unavailable"}
                </div>

            </div>
        `;
    }).join("");

    // Click a vehicle card to focus on its map marker
    vehicleList.querySelectorAll(".gps-vehicle-item").forEach(item => {
        item.addEventListener("click", () => {
            const vehicleId = item.dataset.vehicleId;

            const vehicle = gpsVehicles.find(v =>
                String(v.vehicle_id ?? v.id) === String(vehicleId)
            );

            if (!vehicle || !gpsMap || !hasGPSCoordinates(vehicle)) {
                return;
            }

            gpsMap.setView(
                [
                    Number(vehicle.latitude),
                    Number(vehicle.longitude)
                ],
                16
            );

            const marker = gpsMarkers[vehicleId];

            if (marker) {
                marker.openPopup();
            }
        });
    });
}

// =========================================
// RENDER MAP MARKERS
// =========================================

function renderGPSMarkers(filteredVehicles = gpsVehicles) {
    if (!gpsMap || !gpsMarkerLayer) return;

    gpsMarkerLayer.clearLayers();
    gpsMarkers = {};

    const validVehicles = filteredVehicles.filter(hasGPSCoordinates);

    validVehicles.forEach(vehicle => {
        const latitude = Number(vehicle.latitude);
        const longitude = Number(vehicle.longitude);

        const vehicleId = vehicle.vehicle_id ?? vehicle.id;

        const marker = L.marker(
            [latitude, longitude],
            {
                icon: createGPSMarker(vehicle)
            }
        );

        marker.bindPopup(createGPSPopup(vehicle));
        marker.addTo(gpsMarkerLayer);

        gpsMarkers[vehicleId] = marker;
    });

    if (validVehicles.length > 0) {
        const markerBounds = L.latLngBounds(
            validVehicles.map(vehicle => [
                Number(vehicle.latitude),
                Number(vehicle.longitude)
            ])
        );

        gpsMap.fitBounds(markerBounds, {
            padding: [40, 40],
            maxZoom: 15
        });
    } else {
        gpsMap.setView([11.9416, 79.8083], 12);
    }
}

// =========================================
// SEARCH VEHICLES
// =========================================

function searchGPSVehicles() {
    const searchInput = document.getElementById("gpsVehicleSearch");

    const searchTerm = (searchInput?.value || "")
        .trim()
        .toLowerCase();

    const filteredVehicles = gpsVehicles.filter(vehicle => {
        return (
            String(vehicle.vehicle_number || "")
                .toLowerCase()
                .includes(searchTerm) ||

            String(vehicle.vehicle_type || "")
                .toLowerCase()
                .includes(searchTerm) ||

            String(vehicle.model || "")
                .toLowerCase()
                .includes(searchTerm)
        );
    });

    renderGPSVehicleList(filteredVehicles);
    renderGPSMarkers(filteredVehicles);
}
// =========================================
// LOAD GPS LOCATIONS FROM API
// =========================================

async function loadGPSLocations() {
    const refreshButton = document.getElementById("gpsRefreshBtn");
    const vehicleList = document.getElementById("gpsVehicleList");

    if (refreshButton) {
        refreshButton.disabled = true;

        refreshButton.innerHTML = `
            <i class="fa-solid fa-spinner fa-spin"></i>
            Loading Locations...
        `;
    }

    try {
        const response = await fetch(GPS_API_URL);

        if (!response.ok) {
            throw new Error(`HTTP Error: ${response.status}`);
        }

        const result = await response.json();

        if (!result.success) {
            throw new Error(
                result.message || "GPS API returned an error"
            );
        }

        gpsVehicles = Array.isArray(result.data)
            ? result.data
            : [];

        console.log("GPS vehicles loaded:", gpsVehicles);

        updateGPSStatistics();
        searchGPSVehicles();

    } catch (error) {
        console.error("GPS loading error:", error);

        gpsVehicles = [];

        updateGPSStatistics();
        renderGPSMarkers([]);

        if (vehicleList) {
            vehicleList.innerHTML = `
                <div class="gps-empty-state">
                    <i class="fa-solid fa-triangle-exclamation"></i>
                    <p>Unable to load GPS vehicles</p>
                    <small>${gpsEscapeHTML(error.message)}</small>
                </div>
            `;
        }

    } finally {
        if (refreshButton) {
            refreshButton.disabled = false;

            refreshButton.innerHTML = `
                <i class="fa-solid fa-rotate"></i>
                Refresh Locations
            `;
        }
    }
}

// =========================================
// INITIALIZE GPS PAGE
// =========================================

// =========================================
// INITIALIZE GPS PAGE
// =========================================

document.addEventListener("DOMContentLoaded", () => {

    const gpsMapElement = document.getElementById("gpsMap");

    // Do not initialize GPS on other FleetTrack pages
    if (!gpsMapElement) {
        return;
    }

    console.log("FleetTrack GPS page initialized");

    initializeGPSMap();

    const refreshButton = document.getElementById("gpsRefreshBtn");

    if (refreshButton) {
        refreshButton.addEventListener("click", loadGPSLocations);
    }

    const searchInput = document.getElementById("gpsVehicleSearch");

    if (searchInput) {
        searchInput.addEventListener("input", searchGPSVehicles);
    }
   loadGPSLocations();
   setInterval(() => {
    loadGPSLocations();
}, 10000);
});