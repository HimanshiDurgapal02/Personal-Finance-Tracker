const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const app = require('./app');
const config = require('./config');
const { probe, query, endPool } = require('./db/pool');
const { migrate } = require('./db/migrate');
const { seed } = require('./db/seed');
const cache = require('./services/cache');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Print straight to stderr and exit.
 * console.error + process.exit can lose the message on Windows when output
 * is piped (npm does that), because process.exit races the async write.
 */
function fatal(message) {
  try {
    fs.writeSync(2, `${message}\n`);
  } catch {
    console.error(message);
  }
  process.exit(1);
}

/**
 * Make sure PostgreSQL is reachable. If not (fresh clone, no local PG),
 * automatically boot the bundled embedded PostgreSQL so `npm start`
 * works out of the box for anyone. The embedded server picks a free port
 * (5432, or 5433+ when 5432 is busy) and records it in data/embedded-port.
 */
async function ensureDatabase() {
  // Already running? (leftover embedded instance, or the user's own PG
  // configured with the same local credentials)
  if (await probe()) return null;

  // A DATABASE_URL pointing at a REMOTE database (production) is the
  // user's own responsibility - never start an embedded server for it.
  // Local URLs (127.0.0.1/localhost) can use the embedded fallback.
  if (process.env.DATABASE_URL) {
    let remote = true;
    try {
      const host = new URL(process.env.DATABASE_URL).hostname;
      remote = !['127.0.0.1', 'localhost', '::1'].includes(host);
    } catch {
      remote = true;
    }
    if (remote) {
      throw new Error(
        'DATABASE_URL is set but that database is not reachable. ' +
          'Fix backend/.env (or your platform environment variables) and try again.'
      );
    }
  }

  console.log('[db] PostgreSQL not reachable - starting the bundled embedded instance...');

  // Remove any port note from an earlier run: whatever the embedded setup
  // writes from now on is fresh and can be trusted.
  try {
    fs.unlinkSync(config.embeddedPortFile);
  } catch {
    // no old note - nothing to remove
  }

  const child = spawn(process.execPath, [path.join(__dirname, 'db', 'setupEmbedded.js')], {
    stdio: 'inherit',
  });

  // Wait until the port note exists and the database actually answers
  for (let i = 0; i < 240; i += 1) {
    await sleep(500);
    if (child.exitCode !== null || child.signalCode !== null) break; // setup crashed
    if (fs.existsSync(config.embeddedPortFile) && (await probe(2000))) {
      console.log('[db] embedded PostgreSQL is ready');
      return child;
    }
  }
  throw new Error(
    'Could not start PostgreSQL - the reason is in the [pg] lines above. ' +
      'See TROUBLESHOOTING in START_HERE.md.'
  );
}

async function bootstrap() {
  // 1. Database up? (starts the bundled one if needed)
  const dbChild = await ensureDatabase();

  // 2. Create tables if missing
  await migrate();

  // 3. First run? Load the demo users, categories and sample transactions
  const users = await query('SELECT COUNT(*)::int AS c FROM users');
  if (users.rows[0].c === 0) {
    console.log('[db] first run detected - loading demo data...');
    await seed();
    console.log('[db] demo data ready (admin / user / read-only accounts)');
  }

  // 4. Connect cache layer (Redis with in-memory fallback)
  cache.connect();

  // 5. Listen
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`\n  💸 Personal Finance Tracker is running`);
    console.log(`  → Open http://localhost:${config.port}`);
    console.log(`  → API docs: http://localhost:${config.port}/api-docs`);
    console.log(`  → Demo login: user@demo.com / User@123\n`);
  });

  const shutdown = async (signal) => {
    console.log(`\nShutting down (${signal})...`);
    server.close();
    await cache.shutdown();
    try {
      await endPool();
    } catch {
      // already closed
    }
    if (dbChild && dbChild.exitCode === null) dbChild.kill('SIGTERM');
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  fatal(`Failed to start server: ${err.message}`);
});
