import React, { useState, useEffect, useCallback, useMemo } from 'react';
import client from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import useDebounce from '../hooks/useDebounce';
import Spinner from '../components/Spinner';
import TransactionList from '../components/TransactionList';
import TransactionForm from '../components/TransactionForm';

const PAGE_SIZES = [10, 25, 50, 100];

export default function Transactions() {
  const { canWrite, user } = useAuth();

  // --- Filters -----------------------------------------------------------
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // --- Pagination --------------------------------------------------------
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [sortBy, setSortBy] = useState('tx_date');
  const [order, setOrder] = useState('desc');

  // --- Data --------------------------------------------------------------
  const [categories, setCategories] = useState([]);
  const [result, setResult] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // --- Modal -------------------------------------------------------------
  const [modal, setModal] = useState(null); // null | 'create' | transaction object

  useEffect(() => {
    client
      .get('/categories')
      .then((res) => setCategories(res.data.categories))
      .catch(() => setCategories([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit, sortBy, order };
      if (debouncedSearch) params.search = debouncedSearch;
      if (type) params.type = type;
      if (category) params.category = category;
      if (from) params.from = from;
      if (to) params.to = to;
      const res = await client.get('/transactions', { params });
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.error || 'Failed to load transactions');
    } finally {
      setLoading(false);
    }
  }, [page, limit, sortBy, order, debouncedSearch, type, category, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  // Reset to page 1 whenever filters change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, type, category, from, to, limit]);

  // --- CRUD handlers (useCallback: stable references for memoised list) ---
  const handleSave = useCallback(
    async (payload) => {
      if (modal && modal !== 'create') {
        await client.put(`/transactions/${modal.id}`, payload);
      } else {
        await client.post('/transactions', payload);
      }
      await load();
    },
    [modal, load]
  );

  const handleEdit = useCallback((tx) => setModal(tx), []);
  const handleDelete = useCallback(
    async (tx) => {
      if (!window.confirm(`Delete "${tx.description || tx.category}" (${tx.amount})?`)) return;
      try {
        await client.delete(`/transactions/${tx.id}`);
        await load();
      } catch (err) {
        window.alert(err.response?.data?.error || 'Delete failed');
      }
    },
    [load]
  );
  const closeModal = useCallback(() => setModal(null), []);

  const { items, pagination } = result;
  const startIdx = (pagination.page - 1) * pagination.limit + 1;
  const endIdx = Math.min(pagination.page * pagination.limit, pagination.total);

  const rangeLabel = useMemo(
    () => (pagination.total ? `${startIdx}–${endIdx} of ${pagination.total}` : '0 results'),
    [startIdx, endIdx, pagination.total]
  );

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Transactions</h1>
          <p className="muted">
            {canWrite
              ? 'Search, filter and manage your entries'
              : 'Read-only mode — you can view but not modify entries'}
          </p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => setModal('create')}
          disabled={!canWrite}
          title={canWrite ? 'Add a transaction' : 'Read-only role cannot add transactions'}
        >
          + Add transaction
        </button>
      </div>

      {!canWrite && (
        <div className="callout callout-warn">
          You are signed in as <strong>{user?.role}</strong>. Create, edit and delete actions are
          disabled for this role.
        </div>
      )}

      {/* Filters */}
      <div className="filters card">
        <label className="field">
          <span>Search</span>
          <input
            type="search"
            placeholder="Description or category…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Type</span>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All</option>
            <option value="income">Income</option>
            <option value="expense">Expense</option>
          </select>
        </label>
        <label className="field">
          <span>Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>From</span>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field">
          <span>To</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="field">
          <span>Sort</span>
          <select
            value={`${sortBy}:${order}`}
            onChange={(e) => {
              const [s, o] = e.target.value.split(':');
              setSortBy(s);
              setOrder(o);
            }}
          >
            <option value="tx_date:desc">Date ↓</option>
            <option value="tx_date:asc">Date ↑</option>
            <option value="amount:desc">Amount ↓</option>
            <option value="amount:asc">Amount ↑</option>
            <option value="description:asc">Description A–Z</option>
          </select>
        </label>
      </div>

      {error && <div className="callout callout-error">{error}</div>}
      {loading ? (
        <Spinner label="Loading transactions…" />
      ) : (
        <>
          <TransactionList
            items={items}
            canEdit={canWrite}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />

          {/* Pagination */}
          <div className="pagination">
            <span className="muted">
              Showing {rangeLabel}
            </span>
            <div className="pagination-controls">
              <label className="field field-inline">
                <span>Rows</span>
                <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                  {PAGE_SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="btn btn-outline"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Prev
              </button>
              <span className="page-indicator">
                Page {pagination.page} / {pagination.totalPages}
              </span>
              <button
                className="btn btn-outline"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next →
              </button>
            </div>
          </div>
        </>
      )}

      {modal && (
        <TransactionForm
          categories={categories}
          initial={modal === 'create' ? null : modal}
          canEdit={canWrite}
          onSave={handleSave}
          onClose={closeModal}
        />
      )}
    </div>
  );
}
