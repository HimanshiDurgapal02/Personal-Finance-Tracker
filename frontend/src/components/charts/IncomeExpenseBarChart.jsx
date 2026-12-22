import React, { memo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { formatMoney, formatMonth } from '../../utils/format';

/**
 * Bar chart: income vs expenses side by side.
 * Pass `data` (monthly) or `yearly` (yearly overview) — the xKey adapts.
 */
function IncomeExpenseBarChart({ data, xKey = 'month', labelFormatter = formatMonth }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barGap={4}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey={xKey} tickFormatter={labelFormatter} stroke="var(--muted)" tick={{ fontSize: 12 }} />
        <YAxis
          tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)}
          stroke="var(--muted)"
          tick={{ fontSize: 12 }}
          width={48}
        />
        <Tooltip
          formatter={(value, name) => [
            formatMoney(value),
            name === 'income' ? 'Income' : 'Expense',
          ]}
          labelFormatter={labelFormatter}
          cursor={{ fill: 'var(--hover)' }}
          contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        />
        <Legend />
        <Bar dataKey="income" name="Income" fill="#22c55e" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        <Bar dataKey="expense" name="Expense" fill="#ef4444" radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export default memo(IncomeExpenseBarChart);
