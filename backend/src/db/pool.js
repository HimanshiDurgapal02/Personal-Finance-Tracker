const { Pool, Client } = require('pg');
const fs = require('fs');
const config = require('../config');

/**
 * Central PostgreSQL connection pool.
 * All queries in this codebase use parameterized statements ($1, $2, ...)
 * which is the primary defence against SQL injection.
 *
 * The pool is created lazily on first use so the bootstrap in server.js can
 * first work out which port the embedded PostgreSQL ended up on: it falls
 * back to 5433+ when 5432 is already taken by another program. The chosen
 * port is recorded in backend/data/embedded-port.
 */
let pool = null;

function resolveConnectionString() {
  // An explicit DATABASE_URL (backend/.env or the platform) is the base.
  // For local URLs the port recorded by the embedded bootstrap wins, so a
  // fallback to 5433+ is picked up. Remote URLs are never touched.
  const base = process.env.DATABASE_URL || config.databaseUrl;
  try {
    const port = parseInt(fs.readFileSync(config.embeddedPortFile, 'utf8').trim(), 10);
    if (Number.isInteger(port) && port > 0 && port !== 5432) {
      const url = new URL(base);
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '::1') {
        url.port = String(port);
        return url.toString();
      }
    }
  } catch {
    // No port file yet - the default URL is correct
  }
  return base;
}

function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: resolveConnectionString(),
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
    pool.on('error', (err) => {
      console.error('[pg] unexpected pool error:', err.message);
    });
  }
  return pool;
}

/** Quick reachability check using its own throwaway connection. */
async function probe(timeoutMs = 1500) {
  const client = new Client({
    connectionString: resolveConnectionString(),
    connectionTimeoutMillis: timeoutMs,
  });
  try {
    await client.connect();
    await client.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    try {
      await client.end();
    } catch {
      // never connected - nothing to close
    }
  }
}

/** Run a single parameterized query. */
async function query(text, params) {
  const start = Date.now();
  const res = await getPool().query(text, params);
  if (config.env === 'development') {
    const ms = Date.now() - start;
    if (ms > 200) console.warn(`[pg] slow query (${ms}ms):`, text.slice(0, 80));
  }
  return res;
}

/** Run a set of statements inside one transaction. */
async function transaction(fn) {
  const client = await getPool().connect();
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

/** Close the pool if it was opened (used by scripts and shutdown). */
async function endPool() {
  if (!pool) return;
  const current = pool;
  pool = null;
  await current.end();
}

module.exports = { getPool, probe, query, transaction, endPool };
