import React, { useState, useEffect, useMemo, useCallback } from 'react';
import client from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import Spinner from '../components/Spinner';
import CategoryPieChart from '../components/charts/CategoryPieChart';
import TrendLineChart from '../components/charts/TrendLineChart';
import IncomeExpenseBarChart from '../components/charts/IncomeExpenseBarChart';
import { formatMoney, formatMonth } from '../utils/format';

export default function Dashboard() {
  const { user, canWrite } = useAuth();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = useCallback(async (targetYear) => {
    setLoading(true);
    setError('');
    try {
      const res = await client.get('/analytics', { params: { year: targetYear } });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.error || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics(year);
  }, [year, fetchAnalytics]);

  // Expensive totals derived once per data change (useMemo requirement)
  const kpis = useMemo(() => {
    if (!data) return null;
    const { summary, totals } = data;
    return [
      { key: 'income', label: 'Income this year', value: formatMoney(summary.income), tone: 'positive', sub: `${summary.incomeCount} entries` },
      { key: 'expense', label: 'Expenses this year', value: formatMoney(summary.expense), tone: 'negative', sub: `${summary.expenseCount} entries` },
      { key: 'balance', label: 'Net balance', value: formatMoney(summary.balance), tone: summary.balance >= 0 ? 'positive' : 'negative', sub: 'income − expenses' },
      { key: 'savings', label: 'Savings rate', value: `${summary.savingsRate}%`, tone: summary.savingsRate >= 20 ? 'positive' : 'warning', sub: `All-time: ${formatMoney(totals.balance)}` },
    ];
  }, [data]);

  // Categories memoised for the pie chart
  const pieData = useMemo(() => (data?.categories || []).slice(0, 8), [data]);

  const years = useMemo(() => {
    const ys = new Set((data?.yearly || []).map((y) => y.year));
    ys.add(currentYear);
    return [...ys].sort((a, b) => b - a);
  }, [data, currentYear]);

  const handleYearChange = useCallback((e) => setYear(Number(e.target.value)), []);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">
            {user?.name} · <span className={`role-badge role-${user?.role}`}>{user?.role}</span>
            {!canWrite && ' · view-only access'}
          </p>
        </div>
        <label className="field field-inline">
          <span>Year</span>
          <select value={year} onChange={handleYearChange}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <div className="callout callout-error">{error}</div>}
      {loading && !data && <Spinner label="Loading analytics…" />}

      {data && (
        <>
          <div className="kpi-grid">
            {kpis.map((k) => (
              <div key={k.key} className={`kpi kpi-${k.tone}`}>
                <span className="kpi-label">{k.label}</span>
                <span className="kpi-value">{k.value}</span>
                <span className="kpi-sub">{k.sub}</span>
              </div>
            ))}
          </div>

          <div className="chart-grid">
            <section className="card">
              <h2>Category breakdown</h2>
              <p className="muted">Where your money went in {year}</p>
              <CategoryPieChart data={pieData} />
            </section>

            <section className="card">
              <h2>Income vs expense trend</h2>
              <p className="muted">Monthly movement across {year}</p>
              <TrendLineChart data={data.monthly} />
            </section>

            <section className="card">
              <h2>Income vs expenses</h2>
              <p className="muted">Side-by-side monthly comparison</p>
              <IncomeExpenseBarChart data={data.monthly} />
            </section>

            <section className="card">
              <h2>Yearly overview</h2>
              <p className="muted">All-time spending overview</p>
              <IncomeExpenseBarChart
                data={data.yearly.map((y) => ({ ...y, label: String(y.year) }))}
                xKey="label"
                labelFormatter={(v) => v}
              />
            </section>
          </div>

          <p className="muted cache-note">
            ⚡ Analytics served from cache (15 min TTL) · {formatMonth(`${year}-01`)} report generated at{' '}
            {new Date(data.cachedAt).toLocaleTimeString('en-IN')}
          </p>
        </>
      )}
    </div>
  );
}
