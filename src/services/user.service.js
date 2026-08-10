const bcrypt = require("bcryptjs");
const pool = require("../config/db");

const SALT_ROUNDS = 12;

async function findByEmail(email) {
    const { rows } = await pool.query(
        "SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = $1",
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

async function listAll() {
    const { rows } = await pool.query(
        "SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC"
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

async function deleteUser(id) {
    await pool.query("DELETE FROM users WHERE id = $1", [id]);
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
    deleteUser,
    updateName,
    updatePassword,
};
