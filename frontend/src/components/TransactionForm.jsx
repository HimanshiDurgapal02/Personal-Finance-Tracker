import React, { useState, useEffect, useCallback } from 'react';

const EMPTY = { type: 'expense', amount: '', category_id: '', date: '', description: '' };

/**
 * Modal form for creating/editing a transaction.
 * Handlers are wrapped in useCallback so memoised children never re-render
 * unnecessarily (useCallback requirement of the assignment).
 */
export default function TransactionForm({ categories, initial, canEdit, onSave, onClose }) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initial) {
      setForm({
        type: initial.type,
        amount: String(initial.amount),
        category_id: String(initial.category_id),
        date: initial.date,
        description: initial.description || '',
      });
    } else {
      setForm({
        ...EMPTY,
        date: new Date().toISOString().slice(0, 10),
        category_id: '',
      });
    }
    setError('');
  }, [initial]);

  const handleChange = useCallback((e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    setError('');
  }, []);

  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();
      if (!canEdit) return;
      if (!form.amount || Number(form.amount) <= 0) return setError('Enter a valid amount');
      if (!form.category_id) return setError('Pick a category');
      if (!form.date) return setError('Pick a date');

      setSaving(true);
      try {
        await onSave({
          type: form.type,
          amount: Number(form.amount),
          category_id: Number(form.category_id),
          date: form.date,
          description: form.description.trim(),
        });
        onClose();
      } catch (err) {
        setError(err.response?.data?.details?.[0]?.message || err.response?.data?.error || 'Save failed');
      } finally {
        setSaving(false);
      }
    },
    [form, canEdit, onSave, onClose]
  );

  const visibleCategories = categories.filter(
    (c) => c.kind === 'both' || c.kind === form.type
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h3>{initial ? 'Edit transaction' : 'Add transaction'}</h3>
          <button className="btn btn-ghost" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {!canEdit && (
          <div className="callout callout-warn">
            Your role is read-only — the form is disabled.
          </div>
        )}

        <form onSubmit={handleSubmit} className="form">
          <div className="form-row">
            <label className="field">
              <span>Type</span>
              <select name="type" value={form.type} onChange={handleChange} disabled={!canEdit}>
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </label>

            <label className="field">
              <span>Amount (₹)</span>
              <input
                type="number"
                name="amount"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={form.amount}
                onChange={handleChange}
                disabled={!canEdit}
                required
              />
            </label>
          </div>

          <div className="form-row">
            <label className="field">
              <span>Category</span>
              <select
                name="category_id"
                value={form.category_id}
                onChange={handleChange}
                disabled={!canEdit}
                required
              >
                <option value="">Select…</option>
                {visibleCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Date</span>
              <input
                type="date"
                name="date"
                value={form.date}
                onChange={handleChange}
                disabled={!canEdit}
                required
              />
            </label>
          </div>

          <label className="field">
            <span>Description</span>
            <input
              type="text"
              name="description"
              maxLength={300}
              placeholder="e.g. Groceries at the market"
              value={form.description}
              onChange={handleChange}
              disabled={!canEdit}
            />
          </label>

          {error && <div className="callout callout-error">{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={!canEdit || saving}>
              {saving ? 'Saving…' : initial ? 'Save changes' : 'Add transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
