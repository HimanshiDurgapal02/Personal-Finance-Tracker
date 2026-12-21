const { Pool } = require('pg');
const config = require('../config');

/**
 * Central PostgreSQL connection pool.
 * All queries in this codebase use parameterized statements ($1, $2, ...)
 * which is the primary defence against SQL injection.
 */
const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('[pg] unexpected pool error:', err.message);
});

/** Run a single parameterized query. */
async function query(text, params) {
  const start = Date.now();
  const res = await pool.query(text, params);
  if (config.env === 'development') {
    const ms = Date.now() - start;
    if (ms > 200) console.warn(`[pg] slow query (${ms}ms):`, text.slice(0, 80));
  }
  return res;
}

/** Run a set of statements inside one transaction. */
async function transaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, transaction };
