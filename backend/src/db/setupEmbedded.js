/**
 * Boots a local embedded PostgreSQL instance (no root/sudo, no separate
 * PostgreSQL installation required). Works on Windows, macOS and Linux
 * using the binaries that npm installed into
 * node_modules/@embedded-postgres/<platform>-<arch>.
 *
 *   npm run db:setup     # starts PG and creates finance_db
 *
 * If port 5432 is already taken by another program (a system PostgreSQL,
 * for example) the server automatically falls back to 5433, 5434, ... and
 * records the port it chose in backend/data/embedded-port so the app
 * connects to the right one. Data lives in backend/data/pg. Ctrl+C stops
 * the server.
 *
 * Only three tools ship with the bundled packages (initdb, pg_ctl,
 * postgres) — database creation and health checks therefore use the
 * `pg` npm driver instead of psql/createdb, so nothing from a system
 * PostgreSQL installation is ever required.
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const net = require('net');
const { spawnSync } = require('child_process');
const { Client } = require('pg');
const config = require('../config');

const ROOT = path.join(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT, 'data', 'pg');
const PORT_FILE = config.embeddedPortFile;
const LOG_FILE = path.join(DATA_DIR, 'server.log');
const PORT_CANDIDATES = [5432, 5433, 5434, 5435, 5436, 5437, 5438, 5439, 5440];
const DB_NAME = 'finance_db';
const USER = 'postgres';
// Local-only development database (always bound to 127.0.0.1, never exposed).
// Must match the default DATABASE_URL — real deployments use the URL
// provided by their hosting platform instead.
const PASSWORD = 'postgres';

const IS_WINDOWS = process.platform === 'win32';
const EXE = IS_WINDOWS ? '.exe' : '';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Print straight to stderr and exit. console.error + process.exit can lose
 * the message on Windows when output is piped (npm does that), because
 * process.exit races the async write.
 */
function fatal(message) {
  try {
    fs.writeSync(2, `${message}\n`);
  } catch {
    console.error(message);
  }
  process.exit(1);
}

/** Last lines of the PostgreSQL server log - the real reason behind failures. */
function logTail(lines = 15) {
  try {
    const content = fs.readFileSync(LOG_FILE, 'utf8').trimEnd();
    return content.split(/\r?\n/).slice(-lines).join('\n');
  } catch {
    return '(no server log found)';
  }
}

/**
 * Locate a bundled PostgreSQL binary.
 * 1) ask the platform npm package for its exported path
 * 2) scan every installed @embedded-postgres platform folder's native/bin
 *    (adds .exe on Windows)
 * 3) fall back to the system PATH
 */
async function findBin(name) {
  const target = name + EXE;

  try {
    const platformName = IS_WINDOWS ? 'windows' : process.platform; // windows | darwin | linux
    const mod = await import(`@embedded-postgres/${platformName}-${process.arch}`);
    const exported = mod[name] || (mod.default && mod.default[name]);
    if (exported && fs.existsSync(exported)) return exported;
  } catch {
    // package not installed for this platform - try the next method
  }

  try {
    const base = path.join(ROOT, 'node_modules', '@embedded-postgres');
    for (const pkg of fs.readdirSync(base)) {
      const candidate = path.join(base, pkg, 'native', 'bin', target);
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    // no @embedded-postgres folder at all
  }

  const whichCmd = IS_WINDOWS ? 'where' : 'which';
  const res = spawnSync(whichCmd, [name]);
  if (res.status === 0 && res.stdout) {
    return String(res.stdout).trim().split(/\r?\n/)[0];
  }
  return null;
}

function isClusterInitialised() {
  return fs.existsSync(path.join(DATA_DIR, 'PG_VERSION'));
}

function isRunning(pgCtl) {
  const res = spawnSync(pgCtl, ['-D', DATA_DIR, 'status'], { encoding: 'utf8' });
  return res.status === 0;
}

/** Is something listening on this port? */
function portOpen(port) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port, timeout: 800 });
    sock.once('connect', () => {
      sock.destroy();
      resolve(true);
    });
    sock.once('error', () => resolve(false));
    sock.once('timeout', () => {
      sock.destroy();
      resolve(false);
    });
  });
}

/** Can we log in to PostgreSQL on this port with our credentials? */
async function ping(port) {
  const client = new Client({
    host: '127.0.0.1',
    port,
    user: USER,
    password: PASSWORD,
    database: 'postgres',
    connectionTimeoutMillis: 2000,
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
      // not connected - nothing to close
    }
  }
}

async function ensureDatabase(port) {
  const admin = new Client({
    host: '127.0.0.1',
    port,
    user: USER,
    password: PASSWORD,
    database: 'postgres',
    connectionTimeoutMillis: 3000,
  });
  await admin.connect();
  try {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB_NAME]);
    if (!exists.rows.length) {
      // DB_NAME is a hard-coded constant (only lowercase letters/underscore),
      // so quoting it here is safe.
      await admin.query(`CREATE DATABASE "${DB_NAME}"`);
      console.log(`[pg] database ${DB_NAME} created`);
    } else {
      console.log(`[pg] database ${DB_NAME} already exists`);
    }
  } finally {
    await admin.end();
  }
}

/** Try to start the cluster on `port`. Returns true on success. */
function startCluster(pgCtl, port) {
  // Options contain no filesystem paths (socket dir is /tmp on POSIX and
  // unused on Windows), so spaces in the install path are harmless.
  // shared_buffers is capped at 64 MB so the app also fits inside small
  // free-tier instances (512 MB) — plenty for this dataset.
  const serverOpts =
    (IS_WINDOWS
      ? `-p ${port} -c listen_addresses=127.0.0.1`
      : `-p ${port} -k /tmp -c listen_addresses=127.0.0.1`) +
    ' -c shared_buffers=64MB -c max_connections=30';

  // stdio: 'inherit' -> pg_ctl and PostgreSQL messages appear live, so a
  // failure is never swallowed.
  const res = spawnSync(
    pgCtl,
    ['-D', DATA_DIR, '-l', LOG_FILE, '-o', serverOpts, '-w', '-t', '60', 'start'],
    { stdio: 'inherit' }
  );
  return res.status === 0;
}

async function main() {
  const initdb = await findBin('initdb');
  const pgCtl = await findBin('pg_ctl');
  if (!initdb || !pgCtl) {
    throw new Error(
      'PostgreSQL binaries not found for this platform ' +
        `(${process.platform}-${process.arch}).\n` +
        '  Fix: run "npm run setup" again so npm installs the matching\n' +
        '  @embedded-postgres package for your computer, then retry "npm start".'
    );
  }

  // 1. Initialise the cluster on first run
  if (!isClusterInitialised()) {
    // Remove a half-created directory from an interrupted earlier run
    if (fs.existsSync(DATA_DIR)) {
      fs.rmSync(DATA_DIR, { recursive: true, force: true });
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });

    const pwFile = path.join(os.tmpdir(), `pgpw-${process.pid}-${Date.now()}.txt`);
    fs.writeFileSync(pwFile, `${PASSWORD}\n`, { mode: 0o600 });

    console.log('[pg] initialising cluster (first run only, ~5 seconds)...');
    try {
      const res = spawnSync(
        initdb,
        [
          `-D${DATA_DIR}`,
          `-U${USER}`,
          '--auth=password',
          `--pwfile=${pwFile}`,
          '-EUTF8',
        ],
        { stdio: 'inherit' }
      );
      if (res.status !== 0) {
        throw new Error('initdb failed - see the messages above');
      }
    } finally {
      try {
        fs.unlinkSync(pwFile);
      } catch {
        // already removed
      }
    }
    console.log('[pg] cluster initialised');
  }

  // 2. Pick a port: whatever worked last time first, then 5432 upward
  let recorded = null;
  try {
    recorded = parseInt(fs.readFileSync(PORT_FILE, 'utf8').trim(), 10);
  } catch {
    // no previous run recorded - start from the default list
  }
  const order = [...new Set([...(recorded ? [recorded] : []), ...PORT_CANDIDATES])].filter(
    (p) => Number.isInteger(p) && p > 0
  );

  let chosen = null;
  for (const port of order) {
    if (await ping(port)) {
      console.log(`[pg] server already running on port ${port}`);
      chosen = port;
      break;
    }
    if (await portOpen(port)) {
      console.log(`[pg] port ${port} is in use by another program - trying the next one...`);
      continue;
    }

    console.log(`[pg] starting server on 127.0.0.1:${port}...`);
    if (startCluster(pgCtl, port)) {
      // pg_ctl -w already waited; verify with a real login
      for (let i = 0; i < 10 && !(await ping(port)); i += 1) {
        await sleep(500);
      }
      if (await ping(port)) {
        chosen = port;
        break;
      }
      fatal(`[pg] server started on port ${port} but did not accept connections.\n${logTail()}`);
    }

    // Start failed - the server log has the real reason
    const tail = logTail();
    if (/Address already in use|could not bind/i.test(tail)) {
      console.log(`[pg] port ${port} became busy - trying the next one...`);
      continue;
    }
    fatal(`[pg] could not start PostgreSQL on port ${port}. Server log:\n${tail}`);
  }

  if (!chosen) {
    throw new Error(`no free port found (tried ${order.join(', ')})`);
  }

  // 3. Create the database, then publish the port for the app
  await ensureDatabase(chosen);
  fs.writeFileSync(PORT_FILE, String(chosen));

  console.log(`[pg] ready at postgresql://${USER}:***@127.0.0.1:${chosen}/${DB_NAME}`);

  // Stay alive while Postgres runs; stop it cleanly on Ctrl+C / SIGTERM
  const stop = async () => {
    console.log('\n[pg] stopping server...');
    try {
      spawnSync(pgCtl, ['-D', DATA_DIR, '-w', '-m', 'fast', 'stop'], { timeout: 15000 });
    } catch {
      // best effort
    }
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  setInterval(() => {}, 1 << 30);
}

main().catch((err) => {
  fatal(`[pg] setup failed: ${err.message}`);
});
