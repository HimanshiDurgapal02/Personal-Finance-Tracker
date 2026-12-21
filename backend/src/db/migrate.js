const { query } = require('./pool');

/**
 * Idempotent schema migration. Runs automatically on server boot
 * and can also be executed manually with `npm run db:migrate`.
 */
async function migrate() {
  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id            SERIAL PRIMARY KEY,
      name          VARCHAR(120) NOT NULL,
      email         VARCHAR(255) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      role          VARCHAR(20) NOT NULL DEFAULT 'user'
                    CHECK (role IN ('admin', 'user', 'read-only')),
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS categories (
      id         SERIAL PRIMARY KEY,
      name       VARCHAR(80) NOT NULL UNIQUE,
      kind       VARCHAR(10) NOT NULL DEFAULT 'expense'
                 CHECK (kind IN ('expense', 'income', 'both')),
      color      VARCHAR(20) NOT NULL DEFAULT '#6366f1',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id          SERIAL PRIMARY KEY,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      type        VARCHAR(10) NOT NULL CHECK (type IN ('income', 'expense')),
      amount      NUMERIC(14,2) NOT NULL CHECK (amount > 0),
      description VARCHAR(300) NOT NULL DEFAULT '',
      tx_date     DATE NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_user_date
      ON transactions (user_id, tx_date DESC);
    CREATE INDEX IF NOT EXISTS idx_transactions_user_type
      ON transactions (user_id, type);
    CREATE INDEX IF NOT EXISTS idx_transactions_category
      ON transactions (category_id);
    CREATE INDEX IF NOT EXISTS idx_users_role
      ON users (role);
  `);
  console.log('[db] migration complete');
  return true;
}

module.exports = { migrate };

if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[db] migration failed:', err);
      process.exit(1);
    });
}
