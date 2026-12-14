
const API_BASE = "http://localhost:3000/api";

// LOGIN PAGE
const loginForm = document.getElementById("driverLoginForm");

if (loginForm) {
    if (sessionStorage.getItem("driverToken")) {
        window.location.href = "driver-dashboard.html";
    }

    const passwordInput = document.getElementById("password");
    const togglePassword = document.getElementById("togglePassword");

    togglePassword.addEventListener("click", () => {
        const isPassword = passwordInput.type === "password";

        passwordInput.type = isPassword ? "text" : "password";

        togglePassword.innerHTML = isPassword
            ? '<i class="fa-solid fa-eye-slash"></i>'
            : '<i class="fa-solid fa-eye"></i>';
    });

    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const username = document.getElementById("username").value.trim();
        const password = passwordInput.value;
        const message = document.getElementById("loginMessage");
        const loginBtn = document.getElementById("loginBtn");

        message.textContent = "";
        loginBtn.disabled = true;
        loginBtn.textContent = "Logging in...";

        try {
            const response = await fetch(`${API_BASE}/driver-auth/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Login failed");
            }

            sessionStorage.setItem("driverToken", data.token);
            sessionStorage.setItem("driverInfo", JSON.stringify(data.driver));

            window.location.href = "driver-dashboard.html";

        } catch (error) {
            message.textContent = error.message;
        } finally {
            loginBtn.disabled = false;
            loginBtn.innerHTML =
                'Login <i class="fa-solid fa-arrow-right"></i>';
        }
    });
}


// DASHBOARD PAGE
const attendanceTable = document.getElementById("attendanceTable");

if (attendanceTable) {
    const token = sessionStorage.getItem("driverToken");

    if (!token) {
        window.location.href = "driver-login.html";
    } else {
        loadDriverDashboard();
    }

    async function driverRequest(endpoint) {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const data = await response.json();

        if (response.status === 401) {
            sessionStorage.clear();
            window.location.href = "driver-login.html";
            throw new Error("Please login again");
        }

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Unable to load data");
        }

        return data;
    }

    async function loadDriverDashboard() {
        const driver = JSON.parse(
            sessionStorage.getItem("driverInfo") || "{}"
        );

        document.getElementById("driverWelcome").textContent =
            `Welcome, ${driver.name || "Driver"}`;

        try {
            const [dashboard, attendance, trips, vehicles] =
                await Promise.all([
                    driverRequest("/driver/dashboard"),
                    driverRequest("/driver/attendance"),
                    driverRequest("/driver/trips"),
                    driverRequest("/driver/available-vehicles")
                ]);

            displayDashboard(dashboard);
            displayAttendance(attendance.attendance);
            displayTrips(trips.trips);
            displayVehicles(vehicles.vehicles);

        } catch (error) {
            console.error("Dashboard loading error:", error);

            attendanceTable.innerHTML =
                `<tr><td colspan="5">${escapeHTML(error.message)}</td></tr>`;
        }
    }

    function displayDashboard(data) {
        document.getElementById("todayAttendance").textContent =
            data.today_attendance || "Not Marked";

        document.getElementById("totalTrips").textContent =
            data.trips?.total_trips ?? 0;

        document.getElementById("ongoingTrips").textContent =
            data.trips?.ongoing_trips ?? 0;

        document.getElementById("availableVehicles").textContent =
            data.available_vehicles ?? 0;
    }

    function displayAttendance(rows) {
        if (!rows || rows.length === 0) {
            attendanceTable.innerHTML =
                '<tr><td colspan="5">No attendance records found</td></tr>';
            return;
        }

        attendanceTable.innerHTML = rows.map(item => `
            <tr>
                <td>${formatDate(item.attendance_date)}</td>
                <td>${statusBadge(item.status)}</td>
                <td>${escapeHTML(item.check_in || "-")}</td>
                <td>${escapeHTML(item.check_out || "-")}</td>
                <td>${escapeHTML(item.remarks || "-")}</td>
            </tr>
        `).join("");
    }

    function displayTrips(rows) {
        const table = document.getElementById("tripsTable");

        if (!rows || rows.length === 0) {
            table.innerHTML =
                '<tr><td colspan="6">No assigned trips found</td></tr>';
            return;
        }

        table.innerHTML = rows.map(item => `
            <tr>
                <td>#${escapeHTML(item.trip_id)}</td>
                <td>${escapeHTML(item.vehicle_number || "-")}</td>
                <td>${escapeHTML(item.source || "-")}</td>
                <td>${escapeHTML(item.destination || "-")}</td>
                <td>${formatDate(item.start_date)}</td>
                <td>${statusBadge(item.status)}</td>
            </tr>
        `).join("");
    }

    function displayVehicles(rows) {
        const container =
            document.getElementById("availableVehiclesList");

        if (!rows || rows.length === 0) {
            container.innerHTML = "<p>No available vehicles currently.</p>";
            return;
        }

        container.innerHTML = rows.map(vehicle => `
            <div class="vehicle-card">
                <i class="fa-solid fa-truck"></i>
                <h3>${escapeHTML(vehicle.vehicle_number)}</h3>
                <p>Type: ${escapeHTML(vehicle.vehicle_type || "-")}</p>
                <p>Model: ${escapeHTML(vehicle.model || "-")}</p>
                <p>Capacity: ${escapeHTML(vehicle.capacity ?? "-")}</p>
                ${statusBadge(vehicle.status)}
            </div>
        `).join("");
    }

    function statusBadge(status) {
        const safeStatus = String(status || "Unknown");
        const className = safeStatus.toLowerCase().replace(/\s+/g, "-");

        return `<span class="status-badge status-${escapeHTML(className)}">
            ${escapeHTML(safeStatus)}
        </span>`;
    }

    function formatDate(value) {
        if (!value) return "-";

        const date = String(value).slice(0, 10);
        const parts = date.split("-");

        if (parts.length !== 3) return escapeHTML(value);

        return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    document.getElementById("logoutBtn").addEventListener("click", () => {
        sessionStorage.removeItem("driverToken");
        sessionStorage.removeItem("driverInfo");

       window.location.replace("login.html?type=driver");
    });
}
