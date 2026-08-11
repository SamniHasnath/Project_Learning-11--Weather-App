const pool = require("../config/db");

// userId here is always the *acting* admin/user, not the target of the
// action (e.g. "Deleted user jane@x.com" is logged under the admin who
// clicked delete).
async function record(userId, action) {
    await pool.query("INSERT INTO activity_log (user_id, action) VALUES ($1, $2)", [userId, action]);
}

// Merges the dedicated activity_log (logins, admin actions) with
// search_history (mapped to a readable action string) at query time instead
// of writing every search into activity_log too.
async function recent({ q = "", limit = 50 } = {}) {
    const { rows } = await pool.query(
        `SELECT * FROM (
            (SELECT a.id, COALESCE(u.name, 'Deleted user') AS user_name, a.action AS action, a.created_at
             FROM activity_log a
             LEFT JOIN users u ON u.id = a.user_id
             ORDER BY a.created_at DESC
             LIMIT $2)
            UNION ALL
            (SELECT s.id, u.name AS user_name, ('Searched weather — ' || s.city) AS action, s.searched_at AS created_at
             FROM search_history s
             JOIN users u ON u.id = s.user_id
             ORDER BY s.searched_at DESC
             LIMIT $2)
        ) combined
        WHERE ($1 = '' OR user_name ILIKE '%' || $1 || '%' OR action ILIKE '%' || $1 || '%')
        ORDER BY created_at DESC
        LIMIT $2`,
        [q, limit]
    );
    return rows;
}

// Only clears the admin/auth audit trail - search_history (real per-user
// data used elsewhere in the app) is never touched by this.
async function clear() {
    await pool.query("DELETE FROM activity_log");
}

module.exports = { record, recent, clear };
