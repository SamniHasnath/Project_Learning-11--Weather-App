const bcrypt = require("bcryptjs");
const pool = require("../config/db");

const SALT_ROUNDS = 12;

async function findByEmail(email) {
    const { rows } = await pool.query(
        "SELECT id, name, email, password_hash, role, status, created_at FROM users WHERE email = $1",
        [email.toLowerCase()]
    );
    return rows[0] || null;
}

async function findById(id) {
    const { rows } = await pool.query(
        "SELECT id, name, email, role, created_at FROM users WHERE id = $1",
        [id]
    );
    return rows[0] || null;
}

// Separate from findById so the password hash never travels through a code
// path that might end up handed to a view by mistake.
async function findByIdWithPassword(id) {
    const { rows } = await pool.query(
        "SELECT id, name, email, password_hash, role FROM users WHERE id = $1",
        [id]
    );
    return rows[0] || null;
}

async function createUser({ name, email, password, role = "user" }) {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const { rows } = await pool.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, role, created_at`,
        [name, email.toLowerCase(), passwordHash, role]
    );
    return rows[0];
}

async function verifyPassword(user, password) {
    return bcrypt.compare(password, user.password_hash);
}

// q/status are optional filters for the admin Users page; called with no
// args elsewhere (e.g. the admin dashboard) to list everyone.
async function listAll({ q = "", status = "all" } = {}) {
    const { rows } = await pool.query(
        `SELECT id, name, email, role, status, created_at
         FROM users
         WHERE (name ILIKE $1 OR email ILIKE $1)
           AND ($2 = 'all' OR status = $2)
         ORDER BY created_at DESC`,
        [`%${q}%`, status]
    );
    return rows;
}

async function updateRole(id, role) {
    const { rows } = await pool.query(
        "UPDATE users SET role = $1 WHERE id = $2 RETURNING id, name, email, role",
        [role, id]
    );
    return rows[0] || null;
}

async function updateStatus(id, status) {
    const { rows } = await pool.query(
        "UPDATE users SET status = $1 WHERE id = $2 RETURNING id, name, email, role, status",
        [status, id]
    );
    return rows[0] || null;
}

async function deleteUser(id) {
    await pool.query("DELETE FROM users WHERE id = $1", [id]);
}

async function counts() {
    const { rows } = await pool.query(
        `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'active')::int AS active
         FROM users`
    );
    return rows[0];
}

async function roleCounts() {
    const { rows } = await pool.query(
        `SELECT COUNT(*) FILTER (WHERE role = 'admin')::int AS admin,
                COUNT(*) FILTER (WHERE role = 'user')::int AS user
         FROM users`
    );
    return rows[0];
}

// New signups per month, zero-filled - not cumulative total user count.
async function growthByMonth(months = 6) {
    const { rows } = await pool.query(
        `SELECT date_trunc('month', created_at)::date AS month, COUNT(*)::int AS count
         FROM users
         WHERE created_at >= now() - ($1::int * interval '1 month')
         GROUP BY month
         ORDER BY month`,
        [months]
    );
    const byMonth = new Map(rows.map((r) => [r.month.toISOString().slice(0, 7), r.count]));
    const series = [];
    for (let i = months - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(1);
        d.setMonth(d.getMonth() - i);
        const key = d.toISOString().slice(0, 7);
        series.push({ month: key, count: byMonth.get(key) || 0 });
    }
    return series;
}

async function getPreferences(id) {
    const { rows } = await pool.query(
        `SELECT default_city, use_geo_on_open, save_history, notify_alerts, notify_daily, notify_severe
         FROM users WHERE id = $1`,
        [id]
    );
    return rows[0] || null;
}

async function updatePreferences(id, prefs) {
    const { rows } = await pool.query(
        `UPDATE users SET
            default_city = $1,
            use_geo_on_open = $2,
            save_history = $3,
            notify_alerts = $4,
            notify_daily = $5,
            notify_severe = $6
         WHERE id = $7
         RETURNING default_city, use_geo_on_open, save_history, notify_alerts, notify_daily, notify_severe`,
        [
            prefs.defaultCity || null,
            prefs.useGeoOnOpen,
            prefs.saveHistory,
            prefs.notifyAlerts,
            prefs.notifyDaily,
            prefs.notifySevere,
            id,
        ]
    );
    return rows[0];
}

// Separate from updatePreferences (which overwrites every preference field
// at once) so a lightweight control - like the toggle on the History page -
// can flip this one flag without needing every other preference in the
// request body too.
async function updateSaveHistoryPref(id, saveHistory) {
    await pool.query("UPDATE users SET save_history = $1 WHERE id = $2", [saveHistory, id]);
}

async function updateName(id, name) {
    const { rows } = await pool.query(
        "UPDATE users SET name = $1 WHERE id = $2 RETURNING id, name, email, role",
        [name, id]
    );
    return rows[0] || null;
}

async function updatePassword(id, newPassword) {
    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [passwordHash, id]);
}

module.exports = {
    findByEmail,
    findById,
    findByIdWithPassword,
    createUser,
    verifyPassword,
    listAll,
    updateRole,
    updateStatus,
    deleteUser,
    updateName,
    updatePassword,
    counts,
    roleCounts,
    growthByMonth,
    getPreferences,
    updatePreferences,
    updateSaveHistoryPref,
};
