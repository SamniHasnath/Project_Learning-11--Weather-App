const pool = require("../config/db");

async function record({ endpoint, success, durationMs }) {
    await pool.query(
        "INSERT INTO api_requests (endpoint, success, duration_ms) VALUES ($1, $2, $3)",
        [endpoint, success, durationMs]
    );
}

async function stats() {
    const { rows } = await pool.query(
        `SELECT
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE success)::int AS success,
            COUNT(*) FILTER (WHERE NOT success)::int AS failed
         FROM api_requests`
    );
    const row = rows[0];
    const rate = row.total > 0 ? Math.round((row.success / row.total) * 1000) / 10 : 100;
    return { ...row, rate };
}

async function requestsPerDay(days = 14) {
    const { rows } = await pool.query(
        `SELECT date_trunc('day', created_at)::date AS day, COUNT(*)::int AS count
         FROM api_requests
         WHERE created_at >= now() - ($1::int * interval '1 day')
         GROUP BY day
         ORDER BY day`,
        [days]
    );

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

async function byEndpoint() {
    const { rows } = await pool.query(
        `SELECT endpoint,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE success)::int AS success
         FROM api_requests
         GROUP BY endpoint
         ORDER BY total DESC`
    );
    return rows.map((r) => ({
        ...r,
        rate: r.total > 0 ? Math.round((r.success / r.total) * 1000) / 10 : 100,
    }));
}

module.exports = { record, stats, requestsPerDay, byEndpoint };
