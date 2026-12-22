import React from 'react';

export default function Spinner({ full = false, label = 'Loading…' }) {
  const el = (
    <div className="spinner-wrap" role="status" aria-live="polite">
      <div className="spinner" />
      <span className="spinner-label">{label}</span>
    </div>
  );
  if (!full) return el;
  return <div className="spinner-full">{el}</div>;
}
