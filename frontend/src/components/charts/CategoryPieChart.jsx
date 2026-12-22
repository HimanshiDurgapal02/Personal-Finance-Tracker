import React, { memo } from 'react';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { formatMoney } from '../../utils/format';

/** Pie chart: category-wise expense breakdown. */
function CategoryPieChart({ data }) {
  const total = data.reduce((s, d) => s + d.total, 0);

  if (!total) {
    return <div className="chart-empty">No expense data for this period.</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={300}>
      <PieChart>
        <Pie
          data={data}
          dataKey="total"
          nameKey="category"
          cx="50%"
          cy="50%"
          outerRadius={100}
          innerRadius={45}
          paddingAngle={2}
          isAnimationActive={false}
        >
          {data.map((d) => (
            <Cell key={d.category} fill={d.color || '#6366f1'} stroke="transparent" />
          ))}
        </Pie>
        <Tooltip
          formatter={(value, name) => [formatMoney(value), name]}
          contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        />
        <Legend verticalAlign="bottom" height={36} iconType="circle" />
      </PieChart>
    </ResponsiveContainer>
  );
}

export default memo(CategoryPieChart);
