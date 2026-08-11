const pool = require("../config/db");

const RECENT_LIMIT = 8;

async function record(userId, { city, country, temp, icon }) {
    await pool.query(
        `INSERT INTO search_history (user_id, city, country, temp, icon)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, city, country, temp, icon]
    );
}

async function recentForUser(userId, limit = RECENT_LIMIT) {
    const { rows } = await pool.query(
        `SELECT DISTINCT ON (city) city, country, temp, icon, searched_at
         FROM search_history
         WHERE user_id = $1
         ORDER BY city, searched_at DESC
         LIMIT $2`,
        [userId, limit]
    );
    // DISTINCT ON gives one row per city but not in recency order overall; re-sort here.
    return rows.sort((a, b) => new Date(b.searched_at) - new Date(a.searched_at));
}

async function clearForUser(userId) {
    await pool.query("DELETE FROM search_history WHERE user_id = $1", [userId]);
}

// userId is optional - pass it to scope the ranking to one user (personal
// analytics); omit it for the site-wide admin view.
async function topCities(limit = 5, userId = null) {
    const { rows } = await pool.query(
        `SELECT city, COUNT(*)::int AS searches
         FROM search_history
         ${userId ? "WHERE user_id = $2" : ""}
         GROUP BY city
         ORDER BY searches DESC
         LIMIT $1`,
        userId ? [limit, userId] : [limit]
    );
    return rows;
}

async function stats() {
    const { rows } = await pool.query(
        `SELECT
            (SELECT COUNT(*)::int FROM users) AS total_users,
            (SELECT COUNT(*)::int FROM search_history) AS total_searches`
    );
    return rows[0];
}

async function statsForUser(userId) {
    const { rows } = await pool.query(
        "SELECT COUNT(*)::int AS total_searches FROM search_history WHERE user_id = $1",
        [userId]
    );
    return rows[0];
}

// userId is optional - see topCities.
async function searchesPerDay(days = 14, userId = null) {
    const { rows } = await pool.query(
        `SELECT date_trunc('day', searched_at)::date AS day, COUNT(*)::int AS count
         FROM search_history
         WHERE searched_at >= now() - ($1::int * interval '1 day')
         ${userId ? "AND user_id = $2" : ""}
         GROUP BY day
         ORDER BY day`,
        userId ? [days, userId] : [days]
    );

    // Zero-fill days with no searches so the chart shows a full, honest range
    // rather than silently skipping gaps.
    const byDay = new Map(rows.map((r) => [r.day.toISOString().slice(0, 10), r.count]));
    const series = [];
    for (let i = days - 1; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        const key = date.toISOString().slice(0, 10);
        series.push({ date: key, count: byDay.get(key) || 0 });
    }
    return series;
}

async function topUsers(limit = 6) {
    const { rows } = await pool.query(
        `SELECT u.id, u.name, u.email, COUNT(sh.id)::int AS searches
         FROM search_history sh
         JOIN users u ON u.id = sh.user_id
         GROUP BY u.id, u.name, u.email
         ORDER BY searches DESC
         LIMIT $1`,
        [limit]
    );
    return rows;
}

async function recentActivity(limit = 20) {
    const { rows } = await pool.query(
        `SELECT sh.city, sh.country, sh.searched_at, u.name AS user_name, u.email AS user_email
         FROM search_history sh
         JOIN users u ON u.id = sh.user_id
         ORDER BY sh.searched_at DESC
         LIMIT $1`,
        [limit]
    );
    return rows;
}

module.exports = {
    record,
    recentForUser,
    clearForUser,
    topCities,
    topUsers,
    stats,
    statsForUser,
    searchesPerDay,
    recentActivity,
};
