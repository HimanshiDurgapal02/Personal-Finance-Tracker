const { query, transaction } = require('../db/pool');
const cache = require('./cache');
const {
  sanitizeText,
  sanitizeAmount,
  sanitizeDate,
} = require('../utils/sanitize');

const ALLOWED_SORTS = new Set(['tx_date', 'amount', 'created_at', 'description']);
const ALLOWED_ORDERS = new Set(['asc', 'desc']);

/**
 * List transactions with search, filtering, sorting and pagination.
 * - admin  : sees every transaction (data management privilege)
 * - others : see only their own rows
 */
async function list(userId, role, opts = {}) {
  const {
    page = 1,
    limit = 10,
    search = '',
    type = '',
    category = '',
    from = '',
    to = '',
    sortBy = 'tx_date',
    order = 'desc',
  } = opts;

  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const safeSort = ALLOWED_SORTS.has(sortBy) ? sortBy : 'tx_date';
  const safeOrder = ALLOWED_ORDERS.has(String(order).toLowerCase())
    ? String(order).toLowerCase()
    : 'desc';

  const where = [];
  const params = [];
  let idx = 1;

  if (role !== 'admin') {
    where.push(`t.user_id = $${idx++}`);
    params.push(userId);
  }

  if (type === 'income' || type === 'expense') {
    where.push(`t.type = $${idx++}`);
    params.push(type);
  }

  if (category) {
    where.push(`c.name = $${idx++}`);
    params.push(sanitizeText(category, 80));
  }

  if (search) {
    where.push(`(t.description ILIKE $${idx} OR c.name ILIKE $${idx})`);
    params.push(`%${sanitizeText(search, 120).replace(/[%_]/g, '\\$&')}%`);
    idx += 1;
  }

  if (from && sanitizeDate(from)) {
    where.push(`t.tx_date >= $${idx++}`);
    params.push(from);
  }
  if (to && sanitizeDate(to)) {
    where.push(`t.tx_date <= $${idx++}`);
    params.push(to);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const countRes = await query(
    `SELECT COUNT(*)::int AS total
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       ${whereSql}`,
    params
  );
  const total = countRes.rows[0].total;

  const offset = (safePage - 1) * safeLimit;
  const rowsRes = await query(
    `SELECT t.id, t.type, t.amount::float AS amount, t.description,
            to_char(t.tx_date, 'YYYY-MM-DD') AS date,
            t.created_at, t.updated_at,
            c.id AS category_id, c.name AS category, c.color AS category_color,
            u.id AS owner_id, u.name AS owner_name, u.email AS owner_email
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       JOIN users u ON u.id = t.user_id
       ${whereSql}
       ORDER BY t.${safeSort} ${safeOrder}, t.id DESC
       LIMIT $${idx++} OFFSET $${idx++}`,
    [...params, safeLimit, offset]
  );

  return {
    items: rowsRes.rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

/** Create a transaction and invalidate the owner's analytics cache. */
async function create(userId, input) {
  const amount = sanitizeAmount(input.amount);
  const date = sanitizeDate(input.date);
  if (amount === null) throw Object.assign(new Error('Invalid amount'), { status: 400 });
  if (!date) throw Object.assign(new Error('Invalid date (expected YYYY-MM-DD)'), { status: 400 });
  if (input.type !== 'income' && input.type !== 'expense') {
    throw Object.assign(new Error('type must be income or expense'), { status: 400 });
  }

  const desc = sanitizeText(input.description, 300);
  const catRes = await query(`SELECT id, name FROM categories WHERE id = $1`, [
    parseInt(input.category_id, 10),
  ]);
  if (!catRes.rows.length) {
    throw Object.assign(new Error('Category not found'), { status: 404 });
  }

  const inserted = await query(
    `INSERT INTO transactions (user_id, category_id, type, amount, description, tx_date)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, type, amount::float AS amount, description,
               to_char(tx_date, 'YYYY-MM-DD') AS date, created_at, updated_at`,
    [userId, catRes.rows[0].id, input.type, amount, desc, date]
  );

  await cache.invalidateUser(userId);
  return { ...inserted.rows[0], category: catRes.rows[0].name };
}

/** Update a transaction (admin: any row; user: only their own). */
async function update(txId, user, input) {
  const existing = await query(`SELECT * FROM transactions WHERE id = $1`, [txId]);
  if (!existing.rows.length) {
    throw Object.assign(new Error('Transaction not found'), { status: 404 });
  }
  const row = existing.rows[0];
  if (user.role !== 'admin' && row.user_id !== user.id) {
    throw Object.assign(new Error('You can only modify your own transactions'), {
      status: 403,
    });
  }

  const amount = input.amount !== undefined ? sanitizeAmount(input.amount) : row.amount;
  if (amount === null) throw Object.assign(new Error('Invalid amount'), { status: 400 });
  const currentDate =
    row.tx_date instanceof Date
      ? `${row.tx_date.getFullYear()}-${String(row.tx_date.getMonth() + 1).padStart(2, '0')}-${String(row.tx_date.getDate()).padStart(2, '0')}`
      : String(row.tx_date).slice(0, 10);
  const date = input.date !== undefined ? sanitizeDate(input.date) : currentDate;
  if (!date) throw Object.assign(new Error('Invalid date'), { status: 400 });
  const type = input.type !== undefined ? input.type : row.type;
  if (type !== 'income' && type !== 'expense') {
    throw Object.assign(new Error('type must be income or expense'), { status: 400 });
  }
  let categoryId = input.category_id !== undefined ? parseInt(input.category_id, 10) : row.category_id;
  if (input.category_id !== undefined) {
    const catRes = await query(`SELECT id FROM categories WHERE id = $1`, [categoryId]);
    if (!catRes.rows.length) throw Object.assign(new Error('Category not found'), { status: 404 });
  }
  const description =
    input.description !== undefined ? sanitizeText(input.description, 300) : row.description;

  const updated = await query(
    `UPDATE transactions
        SET category_id = $1, type = $2, amount = $3, description = $4,
            tx_date = $5, updated_at = NOW()
      WHERE id = $6
      RETURNING id, user_id, type, amount::float AS amount, description,
                to_char(tx_date, 'YYYY-MM-DD') AS date, created_at, updated_at`,
    [categoryId, type, amount, description, date, txId]
  );

  await cache.invalidateUser(row.user_id);
  return updated.rows[0];
}

/** Delete a transaction (admin: any row; user: only their own). */
async function remove(txId, user) {
  const existing = await query(`SELECT user_id FROM transactions WHERE id = $1`, [txId]);
  if (!existing.rows.length) {
    throw Object.assign(new Error('Transaction not found'), { status: 404 });
  }
  if (user.role !== 'admin' && existing.rows[0].user_id !== user.id) {
    throw Object.assign(new Error('You can only delete your own transactions'), {
      status: 403,
    });
  }

  await query(`DELETE FROM transactions WHERE id = $1`, [txId]);
  await cache.invalidateUser(existing.rows[0].user_id);
  return true;
}

module.exports = { list, create, update, remove };
