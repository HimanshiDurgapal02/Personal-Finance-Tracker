/**
 * Boots a local embedded PostgreSQL instance (no root/sudo needed).
 * Drives the binaries shipped by @embedded-postgres/linux-x64 directly.
 *
 *   npm run db:setup     # starts PG on 127.0.0.1:5432 and creates finance_db
 *
 * Data lives in backend/data/pg. Ctrl+C stops the server.
 */
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT, 'data', 'pg');
const PORT = 5432;
const DB_NAME = 'finance_db';
const USER = 'postgres';
const PASSWORD = 'postgres';

function findBin(name) {
  const candidates = [
    path.join(ROOT, 'node_modules', '@embedded-postgres', 'linux-x64', 'native', 'bin', name),
    path.join(ROOT, 'node_modules', '.bin', name),
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  const which = spawnSync('which', [name]);
  if (which.status === 0) return String(which.stdout).trim();
  return null;
}

function run(bin, args, opts = {}) {
  const res = spawnSync(bin, args, { encoding: 'utf8', ...opts });
  if (res.status !== 0) {
    const detail = (res.stderr || res.stdout || '').trim().split('\n').slice(-8).join('\n');
    throw new Error(`${path.basename(bin)} exited with code ${res.status}\n${detail}`);
  }
  return res;
}

function isRunning() {
  const res = spawnSync(findBin('pg_ctl'), ['-D', DATA_DIR, 'status'], { encoding: 'utf8' });
  return res.status === 0;
}

function main() {
  const initdb = findBin('initdb');
  const pgCtl = findBin('pg_ctl');
  const psql = findBin('psql');
  const createdb = findBin('createdb');
  if (!initdb || !pgCtl || !psql || !createdb) {
    throw new Error('PostgreSQL binaries not found (run npm install first)');
  }

  // 1. Initialise the cluster on first run
  if (!fs.existsSync(path.join(DATA_DIR, 'PG_VERSION'))) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const pwFile = path.join(ROOT, '.pgpw');
    fs.writeFileSync(pwFile, `${PASSWORD}\n`, { mode: 0o600 });
    console.log('[pg] initialising cluster...');
    run(initdb, ['-D', DATA_DIR, '-U', USER, '--auth=password', '--pwfile', pwFile, '-E', 'UTF8']);
    fs.unlinkSync(pwFile);
    console.log('[pg] cluster initialised');
  }

  // 2. Start the server
  if (!isRunning()) {
    console.log('[pg] starting server on 127.0.0.1:' + PORT + '...');
    run(pgCtl, [
      '-D', DATA_DIR,
      '-l', path.join(DATA_DIR, 'server.log'),
      '-o', `-p ${PORT} -k ${DATA_DIR} -c listen_addresses=127.0.0.1`,
      'start',
    ]);
    // Wait for readiness
    for (let i = 0; i < 30; i += 1) {
      const ping = spawnSync(psql, [
        '-h', '127.0.0.1', '-p', String(PORT), '-U', USER, '-d', 'postgres', '-c', 'SELECT 1',
      ], { encoding: 'utf8', env: { ...process.env, PGPASSWORD: PASSWORD } });
      if (ping.status === 0) break;
      spawnSync('sleep', ['0.5']);
    }
    console.log('[pg] server started');
  } else {
    console.log('[pg] server already running');
  }

  // 3. Create the database
  const exists = spawnSync(psql, [
    '-h', '127.0.0.1', '-p', String(PORT), '-U', USER, '-d', 'postgres', '-tAc',
    `SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'`,
  ], { encoding: 'utf8', env: { ...process.env, PGPASSWORD: PASSWORD } });

  if (String(exists.stdout).trim() !== '1') {
    run(createdb, ['-h', '127.0.0.1', '-p', String(PORT), '-U', USER, DB_NAME], {
      env: { ...process.env, PGPASSWORD: PASSWORD },
    });
    console.log(`[pg] database ${DB_NAME} created`);
  } else {
    console.log(`[pg] database ${DB_NAME} already exists`);
  }

  console.log(`[pg] ready at postgresql://${USER}:***@127.0.0.1:${PORT}/${DB_NAME}`);

  // Stay alive; stop the server on Ctrl+C
  const stop = () => {
    console.log('\n[pg] stopping server...');
    spawnSync(pgCtl, ['-D', DATA_DIR, 'stop', '-m', 'fast']);
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  setInterval(() => {}, 1 << 30);
}

try {
  main();
} catch (err) {
  console.error('[pg] setup failed:', err.message);
  process.exit(1);
}
