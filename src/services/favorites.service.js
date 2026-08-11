const pool = require("../config/db");

async function listForUser(userId) {
    const { rows } = await pool.query(
        "SELECT id, city, country FROM favorite_cities WHERE user_id = $1 ORDER BY created_at ASC",
        [userId]
    );
    return rows;
}

async function findFavorite(userId, city) {
    const { rows } = await pool.query(
        "SELECT id FROM favorite_cities WHERE user_id = $1 AND city = $2",
        [userId, city]
    );
    return rows[0] || null;
}

async function add(userId, city, country) {
    // ON CONFLICT DO NOTHING makes this safe to call even if the (user, city)
    // pair is already favorited, so the "add" button never has to check first.
    await pool.query(
        `INSERT INTO favorite_cities (user_id, city, country)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, city) DO NOTHING`,
        [userId, city, country]
    );
}

async function remove(userId, id) {
    await pool.query("DELETE FROM favorite_cities WHERE id = $1 AND user_id = $2", [id, userId]);
}

async function clearForUser(userId) {
    await pool.query("DELETE FROM favorite_cities WHERE user_id = $1", [userId]);
}

module.exports = { listForUser, findFavorite, add, remove, clearForUser };
