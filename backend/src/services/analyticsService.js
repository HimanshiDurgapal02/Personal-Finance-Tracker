const { query } = require('../db/pool');
const cache = require('./cache');
const config = require('../config');

/**
 * Analytics for the dashboard:
 *  - KPI summary (income / expense / balance for a period)
 *  - 12-month income vs expense trend (line + bar charts)
 *  - category-wise expense breakdown (pie chart)
 *  - yearly spending overview
 *
 * Results are cached per user for 15 minutes and invalidated
 * whenever that user's transactions change.
 */
async function getAnalytics(userId, role, { year } = {}) {
  const scope = role === 'admin' ? 'all' : userId;
  const currentYear = new Date().getFullYear();
  const targetYear = /^\d{4}$/.test(String(year || '')) ? Number(year) : currentYear;
  const cacheKey = `analytics:${scope}:${targetYear}`;

  return cache.wrap(cacheKey, config.cacheTtl.analytics, () => compute(scope, targetYear));
}

async function compute(scope, year) {
  const scopeSql = scope === 'all' ? '' : 'AND t.user_id = $1';
  const scopeParams = scope === 'all' ? [] : [scope];

  // --- KPI summary for the requested year --------------------------------
  const summaryRes = await query(
    `SELECT
        COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'income'), 0)::float  AS income,
        COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'expense'), 0)::float AS expense,
        COUNT(*) FILTER (WHERE t.type = 'income')::int  AS income_count,
        COUNT(*) FILTER (WHERE t.type = 'expense')::int AS expense_count
       FROM transactions t
      WHERE EXTRACT(YEAR FROM t.tx_date) = $${scopeParams.length + 1} ${scopeSql}`,
    [...scopeParams, year]
  );

  // --- All-time totals ----------------------------------------------------
  const totalsRes = await query(
    `SELECT
        COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'income'), 0)::float  AS total_income,
        COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'expense'), 0)::float AS total_expense,
        COUNT(*)::int AS tx_count
       FROM transactions t WHERE 1=1 ${scopeSql}`,
    scopeParams
  );

  // --- Monthly trend: income vs expense for the year ----------------------
  const monthlyRes = await query(
    `SELECT TO_CHAR(t.tx_date, 'YYYY-MM') AS month,
            COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'income'), 0)::float  AS income,
            COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'expense'), 0)::float AS expense
       FROM transactions t
      WHERE EXTRACT(YEAR FROM t.tx_date) = $${scopeParams.length + 1} ${scopeSql}
      GROUP BY 1 ORDER BY 1`,
    [...scopeParams, year]
  );

  // --- Category breakdown (expenses, requested year) ----------------------
  const categoryRes = await query(
    `SELECT c.name AS category, c.color,
            COALESCE(SUM(t.amount), 0)::float AS total,
            COUNT(*)::int AS count
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
      WHERE t.type = 'expense'
        AND EXTRACT(YEAR FROM t.tx_date) = $${scopeParams.length + 1} ${scopeSql}
      GROUP BY c.name, c.color
      ORDER BY total DESC`,
    [...scopeParams, year]
  );

  // --- Yearly overview (all time) -----------------------------------------
  const yearlyRes = await query(
    `SELECT EXTRACT(YEAR FROM t.tx_date)::int AS year,
            COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'income'), 0)::float  AS income,
            COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'expense'), 0)::float AS expense
       FROM transactions t WHERE 1=1 ${scopeSql}
      GROUP BY 1 ORDER BY 1`,
    scopeParams
  );

  // Fill missing months so charts render a continuous 12-point series.
  const monthlyMap = new Map(monthlyRes.rows.map((r) => [r.month, r]));
  const months = [];
  for (let m = 1; m <= 12; m += 1) {
    const key = `${year}-${String(m).padStart(2, '0')}`;
    const row = monthlyMap.get(key);
    months.push({
      month: key,
      label: new Date(Date.UTC(year, m - 1, 1)).toLocaleString('en', { month: 'short' }),
      income: row ? row.income : 0,
      expense: row ? row.expense : 0,
    });
  }

  const summary = summaryRes.rows[0];
  const totals = totalsRes.rows[0];
  const balance = Math.round((summary.income - summary.expense) * 100) / 100;

  return {
    year,
    summary: {
      income: summary.income,
      expense: summary.expense,
      balance,
      savingsRate:
        summary.income > 0
          ? Math.round(((summary.income - summary.expense) / summary.income) * 1000) / 10
          : 0,
      incomeCount: summary.income_count,
      expenseCount: summary.expense_count,
    },
    totals: {
      income: totals.total_income,
      expense: totals.total_expense,
      balance: Math.round((totals.total_income - totals.total_expense) * 100) / 100,
      txCount: totals.tx_count,
    },
    monthly: months,
    categories: categoryRes.rows,
    yearly: yearlyRes.rows,
    cachedAt: new Date().toISOString(),
  };
}

module.exports = { getAnalytics };
