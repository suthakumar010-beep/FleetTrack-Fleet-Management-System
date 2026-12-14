
require("dotenv").config();

const bcrypt = require("bcryptjs");
const db = require("./db");

async function createAccounts() {
    try {
        // 1. Create Admin account
        const adminPassword = await bcrypt.hash("Admin@123", 10);

        await db.query(
            `INSERT INTO admin_accounts
            (username, password_hash, role)
            VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE
            password_hash = VALUES(password_hash),
            is_active = 1`,
            ["admin", adminPassword, "Admin"]
        );

        console.log("Admin account created successfully!");

        // 2. Check whether Driver ID 1 exists
        const [drivers] = await db.query(
            "SELECT driver_id, name FROM drivers WHERE driver_id = ?",
            [1]
        );

        if (drivers.length === 0) {
            throw new Error("Driver ID 1 does not exist.");
        }

        // 3. Create Driver account
        const driverPassword = await bcrypt.hash("Driver@123", 10);

        const [existing] = await db.query(
            `SELECT account_id, driver_id, username
             FROM driver_accounts
             WHERE driver_id = ? OR username = ?`,
            [1, "driver1"]
        );

        if (existing.length > 0) {
            if (
                existing.length > 1 ||
                Number(existing[0].driver_id) !== 1
            ) {
                throw new Error(
                    "Driver account username or ID is already in use."
                );
            }

            await db.query(
                `UPDATE driver_accounts
                 SET username = ?, password_hash = ?, is_active = 1
                 WHERE driver_id = ?`,
                ["driver1", driverPassword, 1]
            );
        } else {
            await db.query(
                `INSERT INTO driver_accounts
                (driver_id, username, password_hash)
                VALUES (?, ?, ?)`,
                [1, "driver1", driverPassword]
            );
        }

        console.log("Driver account created successfully!");
        console.log("Driver:", drivers[0].name);

    } catch (error) {
        console.error("Account creation error:", error.message);
    } finally {
        await db.end();
    }
}

createAccounts();
