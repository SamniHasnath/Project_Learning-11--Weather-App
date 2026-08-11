const pool = require("../config/db");

// Read on every request would mean an extra DB round trip per page load, so
// the single settings row is cached in memory after first load and kept in
// sync on every update() - the same trade-off weather.service.js makes with
// its node-cache, just simpler since there's only ever one row.
let cache = null;

function mapRow(row) {
    return { siteName: row.site_name, maintenanceMode: row.maintenance_mode };
}

async function get() {
    if (cache) return cache;
    const { rows } = await pool.query("SELECT site_name, maintenance_mode FROM site_settings WHERE id = 1");
    cache = mapRow(rows[0]);
    return cache;
}

async function update(patch) {
    const current = await get();
    const next = { ...current, ...patch };
    const { rows } = await pool.query(
        "UPDATE site_settings SET site_name = $1, maintenance_mode = $2 WHERE id = 1 RETURNING site_name, maintenance_mode",
        [next.siteName, next.maintenanceMode]
    );
    cache = mapRow(rows[0]);
    return cache;
}

module.exports = { get, update };
