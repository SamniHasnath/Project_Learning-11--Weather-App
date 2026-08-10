// Creates (or promotes) the admin account from ADMIN_EMAIL / ADMIN_SEED_PASSWORD in .env.
// Deliberately a CLI script, not an HTTP endpoint, so granting admin isn't an API surface.
require("dotenv").config();
const pool = require("../config/db");
const userService = require("../services/user.service");

async function main() {
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_SEED_PASSWORD;

    if (!email || !password) {
        console.error("Set ADMIN_EMAIL and ADMIN_SEED_PASSWORD in .env before running this script.");
        process.exitCode = 1;
        return;
    }

    const existing = await userService.findByEmail(email);
    if (existing) {
        if (existing.role !== "admin") {
            await userService.updateRole(existing.id, "admin");
            console.log(`Promoted existing user ${email} to admin.`);
        } else {
            console.log(`${email} is already an admin.`);
        }
        return;
    }

    await userService.createUser({ name: "Admin", email, password, role: "admin" });
    console.log(`Created admin account for ${email}.`);
}

main()
    .catch((err) => {
        console.error("Failed to seed admin:", err);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
