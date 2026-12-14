// ==========================================
// FLEET MANAGEMENT SYSTEM - BACKEND
// ==========================================
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const db = require("./db");

const fs = require("fs");
const path = require("path");
const multer = require("multer");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// ==========================================
// MIDDLEWARE
// ==========================================

app.use(cors());
app.use(express.json({ limit: "10mb" }));
// ==========================================
// DRIVER AUTHENTICATION MIDDLEWARE
// ==========================================

function authenticateDriver(req, res, next) {

    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Please login first"
        });
    }

    const token = authHeader.split(" ")[1];

    try {
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        req.driver = decoded;

        next();

    } catch (error) {

        return res.status(401).json({
            success: false,
            message: "Invalid or expired login token"
        });
    }
}

// ==========================================
// ADMIN AUTHENTICATION MIDDLEWARE
// ==========================================

function authenticateAdmin(req, res, next) {

    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Admin login required"
        });
    }

    const token = authHeader.split(" ")[1];

    try {
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        if (decoded.role !== "Admin") {
            return res.status(403).json({
                success: false,
                message: "Admin access only"
            });
        }

        req.admin = decoded;

        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired admin token"
        });
    }
}


// ==========================================
// DRIVER LICENSE UPLOAD CONFIGURATION
// ==========================================

const licenseUploadDir = path.join(
    __dirname,
    "uploads",
    "licenses"
);

// Automatically create folder
fs.mkdirSync(licenseUploadDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, licenseUploadDir);
    },

    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();

        const uniqueName =
            `driver_${req.params.id}_${Date.now()}${ext}`;

        cb(null, uniqueName);
    }
});

// Allowed file extensions
const allowedExtensions = [
    ".jpg",
    ".jpeg",
    ".png",
    ".pdf"
];

// Allowed MIME types
const allowedMimeTypes = [
    "image/jpeg",
    "image/png",
    "application/pdf"
];

const uploadLicense = multer({
    storage: storage,

    limits: {
        fileSize: 5 * 1024 * 1024 // 5 MB
    },

    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();

        if (
            allowedExtensions.includes(ext) &&
            allowedMimeTypes.includes(file.mimetype)
        ) {
            cb(null, true);
        } else {
            cb(
                new Error(
                    "Only JPG, JPEG, PNG and PDF files are allowed"
                )
            );
        }
    }
});

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function calculateMileage(fuel, distance, suppliedMileage) {
    const fuelValue = Number(fuel);
    const distanceValue = Number(distance);

    if (
        fuel !== null &&
        fuel !== undefined &&
        distance !== null &&
        distance !== undefined &&
        fuelValue > 0 &&
        distanceValue >= 0
    ) {
        return Number((distanceValue / fuelValue).toFixed(2));
    }

    if (
        suppliedMileage !== null &&
        suppliedMileage !== undefined &&
        suppliedMileage !== ""
    ) {
        return Number(suppliedMileage);
    }

    return null;
}

function validOptionalNumber(value) {
    return (
        value === null ||
        value === undefined ||
        value === "" ||
        (
            Number.isFinite(Number(value)) &&
            Number(value) >= 0
        )
    );
}

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/api/health", async (req, res) => {
    try {
        await db.query("SELECT 1");

        res.json({
            status: "OK",
            database: "Connected"
        });

    } catch (error) {
        res.status(500).json({
            status: "ERROR",
            database: "Disconnected",
            message: error.message
        });
    }
});

// ==========================================
// DASHBOARD
// ==========================================

app.get("/api/dashboard", async (req, res) => {
    try {
        const [vehicles] = await db.query(
            "SELECT COUNT(*) AS total FROM vehicles"
        );

        const [drivers] = await db.query(
            "SELECT COUNT(*) AS total FROM drivers"
        );

        const [trips] = await db.query(
            "SELECT COUNT(*) AS total FROM trips"
        );

        const [activeTrips] = await db.query(
            "SELECT COUNT(*) AS total FROM trips WHERE status = 'Ongoing'"
        );

        const [availableVehicles] = await db.query(
            "SELECT COUNT(*) AS total FROM vehicles WHERE status = 'Available'"
        );

        const [availableDrivers] = await db.query(
            "SELECT COUNT(*) AS total FROM drivers WHERE status = 'Available'"
        );

        res.json({
            totalVehicles: vehicles[0].total,
            totalDrivers: drivers[0].total,
            totalTrips: trips[0].total,
            activeTrips: activeTrips[0].total,
            availableVehicles: availableVehicles[0].total,
            availableDrivers: availableDrivers[0].total
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to load dashboard",
            error: error.message
        });
    }
});

// ==========================================
// VEHICLES - GET
// ==========================================

app.get("/api/vehicles", async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT * FROM vehicles ORDER BY vehicle_id DESC"
        );

        res.json(rows);

    } catch (error) {
        res.status(500).json({
            message: "Unable to fetch vehicles",
            error: error.message
        });
    }
});

// ==========================================
// VEHICLES - CREATE
// ==========================================

app.post("/api/vehicles", async (req, res) => {
    try {
        const {
            vehicle_number,
            vehicle_type,
            model,
            capacity,
            status
        } = req.body;

        if (!vehicle_number || !vehicle_type || !model) {
            return res.status(400).json({
                message: "Vehicle number, type and model are required"
            });
        }

        const [result] = await db.query(
            `INSERT INTO vehicles
            (vehicle_number, vehicle_type, model, capacity, status)
            VALUES (?, ?, ?, ?, ?)`,
            [
                vehicle_number,
                vehicle_type,
                model,
                capacity || 0,
                status || "Available"
            ]
        );

        res.status(201).json({
            message: "Vehicle added successfully",
            vehicle_id: result.insertId
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to add vehicle",
            error: error.message
        });
    }
});

// ==========================================
// VEHICLES - UPDATE
// ==========================================

app.put("/api/vehicles/:id", async (req, res) => {
    try {
        const {
            vehicle_number,
            vehicle_type,
            model,
            capacity,
            status
        } = req.body;

        const [result] = await db.query(
            `UPDATE vehicles
             SET vehicle_number = ?,
                 vehicle_type = ?,
                 model = ?,
                 capacity = ?,
                 status = ?
             WHERE vehicle_id = ?`,
            [
                vehicle_number,
                vehicle_type,
                model,
                capacity,
                status,
                req.params.id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Vehicle not found"
            });
        }

        res.json({
            message: "Vehicle updated successfully"
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to update vehicle",
            error: error.message
        });
    }
});

// ==========================================
// VEHICLES - DELETE
// ==========================================

app.delete("/api/vehicles/:id", async (req, res) => {
    try {
        const [result] = await db.query(
            "DELETE FROM vehicles WHERE vehicle_id = ?",
            [req.params.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Vehicle not found"
            });
        }

        res.json({
            message: "Vehicle deleted successfully"
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to delete vehicle. It may be linked to trips.",
            error: error.message
        });
    }
});

// ==========================================
// DRIVERS - GET
// ==========================================

app.get("/api/drivers", async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT
                driver_id,
                name,
                phone,
                license_number,
                license_expiry,
                status,

                CASE
                    WHEN license_data IS NOT NULL
                    THEN 1
                    ELSE 0
                END AS has_license,

                license_file_name

            FROM drivers
            ORDER BY driver_id DESC
        `);

        res.json(rows);

    } catch (error) {
        console.error("Fetch drivers error:", error);

        res.status(500).json({
            message: "Unable to fetch drivers",
            error: error.message
        });
    }
});


// ==========================================
// DRIVERS - UPLOAD / REPLACE LICENSE BASE64
// ==========================================

app.post("/api/drivers/:id/license", async (req, res) => {
    try {
        const driverId = req.params.id;

        const { license, fileName, fileType } = req.body;

        if (!license || !fileName || !fileType) {
            return res.status(400).json({
                message: "License data, filename and file type are required"
            });
        }

        // Allowed MIME types
        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "application/pdf"
        ];

        if (!allowedTypes.includes(fileType)) {
            return res.status(400).json({
                message: "Only JPG, JPEG, PNG and PDF files are allowed"
            });
        }

        // Check Base64 data URL format
        const match = license.match(
            /^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+/=\r\n]+)$/
        );

        if (!match || match[1] !== fileType) {
            return res.status(400).json({
                message: "Invalid Base64 license data"
            });
        }

        const base64Content = match[2].replace(/\s/g, "");

        // Decode Base64
        const fileBuffer = Buffer.from(base64Content, "base64");

        // Validate file size (5 MB)
        if (fileBuffer.length > 5 * 1024 * 1024) {
            return res.status(400).json({
                message: "License file must not exceed 5 MB"
            });
        }

        // Validate Base64 round-trip
        if (fileBuffer.toString("base64") !== base64Content) {
            return res.status(400).json({
                message: "Invalid Base64 file content"
            });
        }

        // Check driver exists
        const [drivers] = await db.query(
            "SELECT driver_id FROM drivers WHERE driver_id = ?",
            [driverId]
        );

        if (drivers.length === 0) {
            return res.status(404).json({
                message: "Driver not found"
            });
        }

        // Store safe filename
        const safeFileName = path.basename(fileName);

        // Save Base64 data in MySQL
        await db.query(
            `UPDATE drivers
             SET license_data = ?,
                 license_file_name = ?,
                 license_file_type = ?
             WHERE driver_id = ?`,
            [
                license,
                safeFileName,
                fileType,
                driverId
            ]
        );

        res.json({
            message: "Driver license uploaded successfully",
            driver_id: driverId,
            license_file_name: safeFileName,
            license_file_type: fileType
        });

    } catch (error) {
        console.error("Base64 license upload error:", error);

        res.status(500).json({
            message: "Unable to upload driver license",
            error: error.message
        });
    }
});

// ==========================================
// DRIVERS - VIEW LICENSE BASE64
// ==========================================

app.get("/api/drivers/:id/license", async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT
                license_data,
                license_file_name,
                license_file_type
             FROM drivers
             WHERE driver_id = ?`,
            [req.params.id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                message: "Driver not found"
            });
        }

        const license = rows[0];

        if (!license.license_data) {
            return res.status(404).json({
                message: "No license uploaded for this driver"
            });
        }

        res.json({
            license_data: license.license_data,
            license_file_name: license.license_file_name,
            license_file_type: license.license_file_type
        });

    } catch (error) {
        console.error("View Base64 license error:", error);

        res.status(500).json({
            message: "Unable to view license",
            error: error.message
        });
    }
});


// ==========================================
// DRIVERS - CREATE
// ==========================================

app.post("/api/drivers", async (req, res) => {
    try {
        const {
            name,
            phone,
            license_number,
            status
        } = req.body;

        if (!name || !license_number) {
            return res.status(400).json({
                message: "Driver name and license number are required"
            });
        }

        const [result] = await db.query(
            `INSERT INTO drivers
            (name, phone, license_number, status)
            VALUES (?, ?, ?, ?)`,
            [
                name,
                phone || null,
                license_number,
                status || "Available"
            ]
        );

        res.status(201).json({
            message: "Driver added successfully",
            driver_id: result.insertId
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to add driver",
            error: error.message
        });
    }
});

// ==========================================
// DRIVERS - UPDATE
// ==========================================

app.put("/api/drivers/:id", async (req, res) => {
    try {
        const {
            name,
            phone,
            license_number,
            status
        } = req.body;

        const [result] = await db.query(
            `UPDATE drivers
             SET name = ?,
                 phone = ?,
                 license_number = ?,
                 status = ?
             WHERE driver_id = ?`,
            [
                name,
                phone,
                license_number,
                status,
                req.params.id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Driver not found"
            });
        }

        res.json({
            message: "Driver updated successfully"
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to update driver",
            error: error.message
        });
    }
});

// ==========================================
// DRIVERS - DELETE
// ==========================================

app.delete("/api/drivers/:id", async (req, res) => {
    try {
        const [result] = await db.query(
            "DELETE FROM drivers WHERE driver_id = ?",
            [req.params.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Driver not found"
            });
        }

        res.json({
            message: "Driver deleted successfully"
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to delete driver. They may be linked to trips.",
            error: error.message
        });
    }
});

/* =====================================================
   DRIVER ATTENDANCE - GET ALL
===================================================== */

app.get("/api/attendance", async (req, res) => {
    try {
        const { date, status, driver_id } = req.query;

        let sql = `
            SELECT
                a.attendance_id,
                a.driver_id,
                d.name AS driver_name,
                a.attendance_date,
                a.status,
                a.check_in,
                a.check_out,
                a.remarks
            FROM driver_attendance a
            INNER JOIN drivers d
                ON a.driver_id = d.driver_id
            WHERE 1 = 1
        `;

        const values = [];

        if (date) {
            sql += " AND a.attendance_date = ?";
            values.push(date);
        }

        if (status) {
            sql += " AND a.status = ?";
            values.push(status);
        }

        if (driver_id) {
            sql += " AND a.driver_id = ?";
            values.push(driver_id);
        }

        sql += " ORDER BY a.attendance_date DESC, a.attendance_id DESC";

        const [rows] = await db.query(sql, values);

        res.json(rows);

    } catch (error) {
        console.error("Attendance fetch error:", error);

        res.status(500).json({
            message: "Unable to fetch attendance",
            error: error.message
        });
    }
});


/* =====================================================
   DRIVER ATTENDANCE - SUMMARY
===================================================== */

app.get("/api/attendance/summary", async (req, res) => {
    try {
        const date = req.query.date ||
            new Date().toISOString().slice(0, 10);

        const [driverRows] = await db.query(
            "SELECT COUNT(*) AS total FROM drivers"
        );

        const [attendanceRows] = await db.query(
            `SELECT
                SUM(status = 'Present') AS present,
                SUM(status = 'Absent') AS absent,
                SUM(status = 'Leave') AS leave_count
             FROM driver_attendance
             WHERE attendance_date = ?`,
            [date]
        );

        const summary = attendanceRows[0];

        res.json({
            totalDrivers: driverRows[0].total,
            present: Number(summary.present || 0),
            absent: Number(summary.absent || 0),
            leave: Number(summary.leave_count || 0),
            date
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to load attendance summary",
            error: error.message
        });
    }
});


/* =====================================================
   DRIVER ATTENDANCE - CREATE
===================================================== */

app.post("/api/attendance", async (req, res) => {
    try {
        const {
            driver_id,
            attendance_date,
            status,
            check_in,
            check_out,
            remarks
        } = req.body;

        if (!driver_id || !attendance_date || !status) {
            return res.status(400).json({
                message: "Driver, date and status are required"
            });
        }

        const allowedStatuses = [
            "Present",
            "Absent",
            "Leave"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "Invalid attendance status"
            });
        }

        const [drivers] = await db.query(
            "SELECT driver_id FROM drivers WHERE driver_id = ?",
            [driver_id]
        );

        if (drivers.length === 0) {
            return res.status(404).json({
                message: "Driver not found"
            });
        }

        const [result] = await db.query(
            `INSERT INTO driver_attendance
            (
                driver_id,
                attendance_date,
                status,
                check_in,
                check_out,
                remarks
            )
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
                driver_id,
                attendance_date,
                status,
                status === "Present" ? (check_in || null) : null,
                status === "Present" ? (check_out || null) : null,
                remarks || null
            ]
        );

        res.status(201).json({
            message: "Attendance marked successfully",
            attendance_id: result.insertId
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Attendance already exists for this driver and date"
            });
        }

        console.error("Attendance create error:", error);

        res.status(500).json({
            message: "Unable to mark attendance",
            error: error.message
        });
    }
});


/* =====================================================
   DRIVER ATTENDANCE - UPDATE
===================================================== */

app.put("/api/attendance/:id", async (req, res) => {
    try {
        const {
            driver_id,
            attendance_date,
            status,
            check_in,
            check_out,
            remarks
        } = req.body;

        if (!driver_id || !attendance_date || !status) {
            return res.status(400).json({
                message: "Driver, date and status are required"
            });
        }

        const allowedStatuses = [
            "Present",
            "Absent",
            "Leave"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "Invalid attendance status"
            });
        }

        const [result] = await db.query(
            `UPDATE driver_attendance
             SET driver_id = ?,
                 attendance_date = ?,
                 status = ?,
                 check_in = ?,
                 check_out = ?,
                 remarks = ?
             WHERE attendance_id = ?`,
            [
                driver_id,
                attendance_date,
                status,
                status === "Present" ? (check_in || null) : null,
                status === "Present" ? (check_out || null) : null,
                remarks || null,
                req.params.id
            ]
        );

        if (result.affectedRows === 0) {
            const [existing] = await db.query(
                "SELECT attendance_id FROM driver_attendance WHERE attendance_id = ?",
                [req.params.id]
            );

            if (existing.length === 0) {
                return res.status(404).json({
                    message: "Attendance record not found"
                });
            }
        }

        res.json({
            message: "Attendance updated successfully"
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Attendance already exists for this driver and date"
            });
        }

        res.status(500).json({
            message: "Unable to update attendance",
            error: error.message
        });
    }
});


/* =====================================================
   DRIVER ATTENDANCE - DELETE
===================================================== */

app.delete("/api/attendance/:id", async (req, res) => {
    try {
        const [result] = await db.query(
            "DELETE FROM driver_attendance WHERE attendance_id = ?",
            [req.params.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Attendance record not found"
            });
        }

        res.json({
            message: "Attendance deleted successfully"
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to delete attendance",
            error: error.message
        });
    }
});



// ==========================================
// TRIPS - GET
// ==========================================

app.get("/api/trips", async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT
                t.trip_id AS id,
                t.trip_id,
                t.vehicle_id,
                t.driver_id,

                t.source AS origin,
                t.source,
                t.destination,

                t.start_date AS trip_date,
                t.start_date,
                t.end_date,
                t.status,

                t.fuel_used,
                t.distance_km,
                t.mileage_kmpl,

                v.vehicle_number,
                v.vehicle_type,
                v.model AS vehicle_model,
                CONCAT(v.vehicle_type, ' - ', v.model) AS vehicle_name,

                d.name AS driver_name,
                d.phone AS driver_phone

            FROM trips t

            LEFT JOIN vehicles v
                ON t.vehicle_id = v.vehicle_id

            LEFT JOIN drivers d
                ON t.driver_id = d.driver_id

            ORDER BY t.trip_id DESC`
        );

        res.json(rows);

    } catch (error) {
        res.status(500).json({
            message: "Unable to fetch trips",
            error: error.message
        });
    }
});

// ==========================================
// TRIPS - CREATE
// ==========================================

app.post("/api/trips", async (req, res) => {
    try {
        const {
            vehicle_id,
            driver_id,
            source,
            origin,
            destination,
            start_date,
            trip_date,
            end_date,
            fuel_used,
            distance_km,
            mileage_kmpl,
            status
        } = req.body;

        const tripSource = source || origin;
        const tripStartDate = start_date || trip_date;

        if (
            !vehicle_id ||
            !driver_id ||
            !tripSource ||
            !destination ||
            !tripStartDate
        ) {
            return res.status(400).json({
                message: "Please fill in all required trip fields"
            });
        }

        if (
            !validOptionalNumber(fuel_used) ||
            !validOptionalNumber(distance_km) ||
            !validOptionalNumber(mileage_kmpl)
        ) {
            return res.status(400).json({
                message: "Fuel, distance and mileage must be valid non-negative numbers"
            });
        }

        const fuelValue =
            fuel_used === "" || fuel_used === undefined
                ? null
                : fuel_used;

        const distanceValue =
            distance_km === "" || distance_km === undefined
                ? null
                : distance_km;

        const calculatedMileage = calculateMileage(
            fuelValue,
            distanceValue,
            mileage_kmpl
        );

        const [result] = await db.query(
            `INSERT INTO trips
            (
                vehicle_id,
                driver_id,
                source,
                destination,
                start_date,
                end_date,
                status,
                fuel_used,
                distance_km,
                mileage_kmpl
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                vehicle_id,
                driver_id,
                tripSource,
                destination,
                tripStartDate,
                end_date || null,
                status || "Scheduled",
                fuelValue,
                distanceValue,
                calculatedMileage
            ]
        );

        res.status(201).json({
            message: "Trip added successfully",
            trip_id: result.insertId
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to add trip",
            error: error.message
        });
    }
});

// ==========================================
// TRIPS - UPDATE
// ==========================================

app.put("/api/trips/:id", async (req, res) => {
    try {
        const {
            vehicle_id,
            driver_id,
            source,
            origin,
            destination,
            start_date,
            trip_date,
            end_date,
            fuel_used,
            distance_km,
            mileage_kmpl,
            status
        } = req.body;

        const tripSource = source || origin;
        const tripStartDate = start_date || trip_date;

        if (
            !vehicle_id ||
            !driver_id ||
            !tripSource ||
            !destination ||
            !tripStartDate
        ) {
            return res.status(400).json({
                message: "Please fill in all required trip fields"
            });
        }

        if (
            !validOptionalNumber(fuel_used) ||
            !validOptionalNumber(distance_km) ||
            !validOptionalNumber(mileage_kmpl)
        ) {
            return res.status(400).json({
                message: "Fuel, distance and mileage must be valid non-negative numbers"
            });
        }

        const fuelValue =
            fuel_used === "" || fuel_used === undefined
                ? null
                : fuel_used;

        const distanceValue =
            distance_km === "" || distance_km === undefined
                ? null
                : distance_km;

        const calculatedMileage = calculateMileage(
            fuelValue,
            distanceValue,
            mileage_kmpl
        );

        const [result] = await db.query(
            `UPDATE trips
             SET vehicle_id = ?,
                 driver_id = ?,
                 source = ?,
                 destination = ?,
                 start_date = ?,
                 end_date = ?,
                 status = ?,
                 fuel_used = ?,
                 distance_km = ?,
                 mileage_kmpl = ?
             WHERE trip_id = ?`,
            [
                vehicle_id,
                driver_id,
                tripSource,
                destination,
                tripStartDate,
                end_date || null,
                status || "Scheduled",
                fuelValue,
                distanceValue,
                calculatedMileage,
                req.params.id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Trip not found"
            });
        }

        res.json({
            message: "Trip updated successfully"
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to update trip",
            error: error.message
        });
    }
});

// ==========================================
// TRIPS - DELETE
// ==========================================

app.delete("/api/trips/:id", async (req, res) => {
    try {
        const [result] = await db.query(
            "DELETE FROM trips WHERE trip_id = ?",
            [req.params.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Trip not found"
            });
        }

        res.json({
            message: "Trip deleted successfully"
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to delete trip",
            error: error.message
        });
    }
});


// ==========================================
// GPS - GET ALL VEHICLE LOCATIONS
// ==========================================

app.get("/api/vehicle-locations", async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT
                v.vehicle_id,
                v.vehicle_number,
                v.vehicle_type,
                v.model,

                vl.location_id,
                vl.latitude,
                vl.longitude,

                COALESCE(vl.speed, 0) AS speed,

                COALESCE(vl.status, 'Stopped') AS status,

                vl.recorded_at

            FROM vehicles v

            LEFT JOIN vehicle_locations vl
                ON vl.location_id = (
                    SELECT location_id
                    FROM vehicle_locations
                    WHERE vehicle_id = v.vehicle_id
                    ORDER BY recorded_at DESC, location_id DESC
                    LIMIT 1
                )

            ORDER BY v.vehicle_id ASC
        `);

        res.json({
            success: true,
            total: rows.length,
            data: rows
        });

    } catch (error) {
        console.error("GPS location error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch GPS locations",
            error: error.message
        });
    }
});
// ==========================================
// DRIVER LOGIN API
// ==========================================

app.post("/api/driver-auth/login", async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: "Username and password are required"
            });
        }

        const [rows] = await db.query(
            `SELECT
                da.account_id,
                da.driver_id,
                da.username,
                da.password_hash,
                da.is_active,
                d.name,
                d.phone,
                d.license_number
            FROM driver_accounts da
            JOIN drivers d
                ON da.driver_id = d.driver_id
            WHERE da.username = ?
            LIMIT 1`,
            [username]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password"
            });
        }

        const driver = rows[0];

        if (!driver.is_active) {
            return res.status(403).json({
                success: false,
                message: "Your account is inactive"
            });
        }

        const passwordMatch = await bcrypt.compare(
            password,
            driver.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password"
            });
        }

        if (!process.env.JWT_SECRET) {
            throw new Error("JWT_SECRET is missing in .env");
        }

        const token = jwt.sign(
            {
                account_id: driver.account_id,
                driver_id: driver.driver_id
            },
            process.env.JWT_SECRET,
            { expiresIn: "8h" }
        );

        return res.json({
            success: true,
            message: "Login successful",
            token,
            driver: {
                driver_id: driver.driver_id,
                name: driver.name,
                username: driver.username,
                phone: driver.phone,
                license_number: driver.license_number
            }
        });

    } catch (error) {
        console.error("Driver login error:", error);

        return res.status(500).json({
            success: false,
            message: "Server error during login"
        });
    }
});

// ==========================================
// ADMIN LOGIN API
// ==========================================

app.post("/api/admin-auth/login", async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: "Username and password are required"
            });
        }

        const [rows] = await db.query(
            `SELECT admin_id, username, password_hash,
                    role, is_active
             FROM admin_accounts
             WHERE username = ?
             LIMIT 1`,
            [username]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password"
            });
        }

        const admin = rows[0];

        if (!admin.is_active) {
            return res.status(403).json({
                success: false,
                message: "Admin account is inactive"
            });
        }

        const match = await bcrypt.compare(
            password,
            admin.password_hash
        );

        if (!match) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password"
            });
        }

        if (!process.env.JWT_SECRET) {
            throw new Error("JWT_SECRET missing");
        }

        const token = jwt.sign(
            {
                admin_id: admin.admin_id,
                username: admin.username,
                role: admin.role
            },
            process.env.JWT_SECRET,
            { expiresIn: "8h" }
        );

        res.json({
            success: true,
            message: "Admin login successful",
            token,
            admin: {
                admin_id: admin.admin_id,
                username: admin.username,
                role: admin.role
            }
        });

    } catch (error) {
        console.error("Admin login error:", error);

        res.status(500).json({
            success: false,
            message: "Server error during admin login"
        });
    }
});

/* =========================================
   DRIVER DASHBOARD APIs
========================================= */

// 1. Get logged-in driver's attendance
app.get("/api/driver/attendance", authenticateDriver, async (req, res) => {
    try {
        const driverId = req.driver.driver_id;

        const [rows] = await db.query(
            `SELECT *
             FROM driver_attendance
             WHERE driver_id = ?
             ORDER BY attendance_date DESC`,
            [driverId]
        );

        res.json({
            success: true,
            attendance: rows
        });
    } catch (error) {
        console.error("Driver attendance error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch attendance"
        });
    }
});


// 2. Get logged-in driver's assigned trips
app.get("/api/driver/trips", authenticateDriver, async (req, res) => {
    try {
        const driverId = req.driver.driver_id;

        const [rows] = await db.query(
            `SELECT
                t.*,
                v.vehicle_number,
                v.vehicle_type,
                v.model
             FROM trips t
             LEFT JOIN vehicles v
                ON t.vehicle_id = v.vehicle_id
             WHERE t.driver_id = ?
             ORDER BY t.start_date DESC`,
            [driverId]
        );

        res.json({
            success: true,
            trips: rows
        });
    } catch (error) {
        console.error("Driver trips error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch assigned trips"
        });
    }
});


// 3. Get available vehicles
app.get("/api/driver/available-vehicles", authenticateDriver, async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT
                vehicle_id,
                vehicle_number,
                vehicle_type,
                model,
                capacity,
                status
             FROM vehicles
             WHERE status = 'Available'
             ORDER BY vehicle_id DESC`
        );

        res.json({
            success: true,
            vehicles: rows
        });
    } catch (error) {
        console.error("Available vehicles error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch available vehicles"
        });
    }
});


// 4. Get driver dashboard summary
app.get("/api/driver/dashboard", authenticateDriver, async (req, res) => {
    try {
        const driverId = req.driver.driver_id;

        const [attendance] = await db.query(
            `SELECT status
             FROM driver_attendance
             WHERE driver_id = ?
             AND attendance_date = CURDATE()
             LIMIT 1`,
            [driverId]
        );

        const [tripCounts] = await db.query(
            `SELECT
                COUNT(*) AS total_trips,
                SUM(status = 'Ongoing') AS ongoing_trips,
                SUM(status = 'Completed') AS completed_trips
             FROM trips
             WHERE driver_id = ?`,
            [driverId]
        );

        const [vehicleCounts] = await db.query(
            `SELECT COUNT(*) AS available_vehicles
             FROM vehicles
             WHERE status = 'Available'`
        );

        res.json({
            success: true,
            driver: {
                driver_id: driverId
            },
            today_attendance: attendance.length
                ? attendance[0].status
                : "Not Marked",
            trips: tripCounts[0],
            available_vehicles: vehicleCounts[0].available_vehicles
        });

    } catch (error) {
        console.error("Driver dashboard error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to fetch dashboard data"
        });
    }
});
// ==========================================
// START SERVER
// ==========================================

app.listen(PORT, () => {
    console.log(
        `FleetTrack backend running at http://localhost:${PORT}`
    );
});
app.get("/api", (req, res) => {
    res.json({
        message: "FleetTrack API is running successfully",
        endpoints: [
            "/api/vehicles",
            "/api/drivers",
            "/api/trips"
        ]
    });
});
