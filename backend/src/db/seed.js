/**
 * Seeds demo users (admin / user / read-only), categories and ~300
 * sample transactions spread over the last 18 months.
 *
 *   npm run db:seed
 */
const bcrypt = require('bcryptjs');
const { query, transaction, endPool } = require('./pool');
const { migrate } = require('./migrate');

const CATEGORIES = [
  ['Food & Dining', 'expense', '#f97316'],
  ['Transport', 'expense', '#3b82f6'],
  ['Entertainment', 'expense', '#a855f7'],
  ['Utilities', 'expense', '#eab308'],
  ['Shopping', 'expense', '#ec4899'],
  ['Healthcare', 'expense', '#14b8a6'],
  ['Rent', 'expense', '#64748b'],
  ['Education', 'expense', '#0ea5e9'],
  ['Salary', 'income', '#22c55e'],
  ['Freelance', 'income', '#84cc16'],
  ['Investments', 'income', '#10b981'],
  ['Other', 'expense', '#94a3b8'],
];

// Category id matching each EXPENSE_TEMPLATES entry
// Food(1) Transport(2) Entertainment(3) Utilities(4) Shopping(5)
// Healthcare(6) Rent(7) Education(8) Other(12)
const TEMPLATE_CATEGORY = [1, 2, 3, 4, 5, 6, 7, 8, 1, 4, 12, 12];

const EXPENSE_TEMPLATES = [
  ['Groceries at the market', [300, 2200]],
  ['Auto / cab fare', [60, 600]],
  ['Movie tickets', [200, 700]],
  ['Electricity bill', [800, 2400]],
  ['Clothing purchase', [500, 4500]],
  ['Pharmacy / doctor visit', [150, 1800]],
  ['Monthly rent', [12000, 18000]],
  ['Online course', [500, 3000]],
  ['Lunch with friends', [250, 900]],
  ['Mobile recharge', [199, 799]],
  ['Gym membership', [800, 2000]],
  ['Gift for family', [500, 3500]],
];

const INCOME_TEMPLATES = [
  ['Monthly salary', [85000, 120000]],
  ['Freelance project', [8000, 35000]],
  ['Mutual fund dividend', [500, 3000]],
];

// Deterministic PRNG so every seed run produces the same dataset.
function mulberry32(seed) {
  return function rand() {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rand, arr) {
  return arr[Math.floor(rand() * arr.length)];
}

async function seed() {
  await migrate();
  const rand = mulberry32(42);

  // --- Categories --------------------------------------------------------
  for (const [name, kind, color] of CATEGORIES) {
    await query(
      `INSERT INTO categories (name, kind, color) VALUES ($1, $2, $3)
       ON CONFLICT (name) DO NOTHING`,
      [name, kind, color]
    );
  }

  // --- Demo users --------------------------------------------------------
  const users = [
    ['Admin User', 'admin@demo.com', 'Admin@123', 'admin'],
    ['Regular User', 'user@demo.com', 'User@123', 'user'],
    ['Read Only User', 'viewer@demo.com', 'Viewer@123', 'read-only'],
  ];
  const userIds = {};
  for (const [name, email, password, role] of users) {
    const hash = await bcrypt.hash(password, 10);
    const res = await query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [name, email, hash, role]
    );
    userIds[role] = res.rows[0].id;
  }

  // --- Transactions ------------------------------------------------------
  const existing = await query(`SELECT COUNT(*)::int AS c FROM transactions`);
  if (existing.rows[0].c > 0) {
    console.log('[seed] transactions already present, skipping generation');
    return;
  }

  const today = new Date();
  const rows = [];

  const push = (userId, categoryId, type, amount, description, date) => {
    rows.push([userId, categoryId, type, amount, description, date]);
  };

  // Primary demo user: rich history for charts + pagination
  for (let monthsAgo = 17; monthsAgo >= 0; monthsAgo -= 1) {
    const base = new Date(today.getFullYear(), today.getMonth() - monthsAgo, 1);

    // Salary every month
    const salaryDay = 1;
    push(
      userIds.user,
      pick(rand, [9]),
      'income',
      Math.round((85000 + rand() * 35000) / 100) * 100,
      'Monthly salary',
      iso(new Date(base.getFullYear(), base.getMonth(), salaryDay))
    );

    // Occasional freelance income
    if (rand() < 0.45) {
      push(
        userIds.user,
        10,
        'income',
        Math.round(5000 + rand() * 30000),
        'Freelance web project',
        iso(new Date(base.getFullYear(), base.getMonth(), 8 + Math.floor(rand() * 18)))
      );
    }

    // Investment dividend quarterly
    if (base.getMonth() % 3 === 0 && rand() < 0.8) {
      push(userIds.user, 11, 'income', Math.round(600 + rand() * 2500), 'Mutual fund dividend', iso(new Date(base.getFullYear(), base.getMonth(), 15)));
    }

    // Expenses: 12-20 per month
    const count = 12 + Math.floor(rand() * 9);
    for (let i = 0; i < count; i += 1) {
      const templateIdx = Math.floor(rand() * EXPENSE_TEMPLATES.length);
      const [desc, [lo, hi]] = EXPENSE_TEMPLATES[templateIdx];
      const categoryId = TEMPLATE_CATEGORY[templateIdx] || 12;
      const amount = Math.round(lo + rand() * (hi - lo));
      const day = 1 + Math.floor(rand() * 27);
      push(
        userIds.user,
        categoryId,
        'expense',
        amount,
        desc,
        iso(new Date(base.getFullYear(), base.getMonth(), day))
      );
    }
  }

  // Admin gets a handful of rows so the admin dashboard is not empty
  for (let monthsAgo = 5; monthsAgo >= 0; monthsAgo -= 1) {
    const base = new Date(today.getFullYear(), today.getMonth() - monthsAgo, 1);
    push(userIds.admin, 9, 'income', 150000, 'Monthly salary', iso(new Date(base.getFullYear(), base.getMonth(), 1)));
    push(userIds.admin, 1, 'expense', 1200 + Math.floor(rand() * 1500), 'Groceries at the market', iso(new Date(base.getFullYear(), base.getMonth(), 6)));
    push(userIds.admin, 4, 'expense', 900 + Math.floor(rand() * 1200), 'Electricity bill', iso(new Date(base.getFullYear(), base.getMonth(), 12)));
  }

  // Read-only user: a small history (viewable, not editable)
  for (let monthsAgo = 3; monthsAgo >= 0; monthsAgo -= 1) {
    const base = new Date(today.getFullYear(), today.getMonth() - monthsAgo, 1);
    push(userIds['read-only'], 9, 'income', 60000, 'Monthly salary', iso(new Date(base.getFullYear(), base.getMonth(), 1)));
    push(userIds['read-only'], 1, 'expense', 750, 'Groceries at the market', iso(new Date(base.getFullYear(), base.getMonth(), 9)));
    push(userIds['read-only'], 2, 'expense', 240, 'Auto / cab fare', iso(new Date(base.getFullYear(), base.getMonth(), 17)));
  }

  await transaction(async (client) => {
    for (const [userId, categoryId, type, amount, description, date] of rows) {
      await client.query(
        `INSERT INTO transactions (user_id, category_id, type, amount, description, tx_date)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, categoryId, type, amount, description, date]
      );
    }
  });

  console.log(`[seed] inserted ${rows.length} transactions`);
}

function iso(d) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// When run directly (`npm run db:seed`) close the pool when finished;
// when imported (e.g. by server.js on first boot) leave it open.
if (require.main === module) {
  seed()
    .then(() => {
      console.log('[seed] done');
      return endPool();
    })
    .catch(async (err) => {
      console.error('[seed] failed:', err);
      await endPool();
      process.exit(1);
    });
}

module.exports = { seed };
