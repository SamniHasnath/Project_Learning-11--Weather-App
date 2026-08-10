const { Pool } = require("pg");

// A pool re-uses a small set of open connections instead of opening a new
// one per query, which is what you want under any real request load.
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

pool.on("error", (err) => {
    console.error("Unexpected error on idle Postgres client", err);
});

module.exports = pool;
