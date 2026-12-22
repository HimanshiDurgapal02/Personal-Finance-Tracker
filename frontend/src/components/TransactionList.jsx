import React, { memo, useCallback } from 'react';
import { FixedSizeList } from 'react-window';
import { formatMoneyExact, formatDate } from '../utils/format';

const ROW_HEIGHT = 54;
const LIST_HEIGHT = 560;

const gridCols = { display: 'grid', gridTemplateColumns: '110px 130px 1fr 92px 120px 84px', gap: 8 };

/**
 * Transaction rows rendered with react-window virtual scrolling, so even
 * large lists (page sizes up to 100+) stay smooth.
 * The component itself is memoised and receives stable callbacks.
 */
const Row = memo(function Row({ index, style, data }) {
  const { items, canEdit, onEdit, onDelete } = data;
  const t = items[index];
  if (!t) return null;

  return (
    <div style={{ ...style, ...gridCols, alignItems: 'center' }} className="tx-row">
      <span className="tx-date">{formatDate(t.date)}</span>
      <span className="chip" style={{ '--chip': t.category_color || '#6366f1' }}>
        {t.category}
      </span>
      <span className="tx-desc" title={t.description}>
        {t.description || '—'}
        {t.owner_name && <em className="tx-owner"> · {t.owner_name}</em>}
      </span>
      <span className={`tx-type type-${t.type}`}>{t.type}</span>
      <span className={`tx-amount ${t.type}`}>{formatMoneyExact(t.amount)}</span>
      <span className="tx-actions">
        <button
          className="btn btn-icon"
          title={canEdit ? 'Edit' : 'Read-only role cannot edit'}
          disabled={!canEdit}
          onClick={() => onEdit(t)}
        >
          ✎
        </button>
        <button
          className="btn btn-icon btn-danger"
          title={canEdit ? 'Delete' : 'Read-only role cannot delete'}
          disabled={!canEdit}
          onClick={() => onDelete(t)}
        >
          🗑
        </button>
      </span>
    </div>
  );
});

function TransactionList({ items, canEdit, onEdit, onDelete }) {
  const itemData = { items, canEdit, onEdit, onDelete };

  const handleKeyDown = useCallback(
    (e) => {
      // Keyboard navigation for the virtual list
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const list = e.currentTarget;
      const active = document.activeElement;
      if (!list.contains(active)) return;
      e.preventDefault();
      const idx = Number(active.dataset.index || 0);
      const next = e.key === 'ArrowDown' ? Math.min(idx + 1, items.length - 1) : Math.max(idx - 1, 0);
      list.querySelector(`[data-index="${next}"]`)?.focus();
    },
    [items.length]
  );

  if (!items.length) {
    return <div className="empty-state">No transactions match your filters.</div>;
  }

  return (
    <div className="tx-list" onKeyDown={handleKeyDown}>
      <div className="tx-header" style={gridCols}>
        <span>Date</span>
        <span>Category</span>
        <span>Description</span>
        <span>Type</span>
        <span>Amount</span>
        <span>Actions</span>
      </div>
      <FixedSizeList
        height={Math.min(LIST_HEIGHT, items.length * ROW_HEIGHT + 2)}
        width="100%"
        itemCount={items.length}
        itemSize={ROW_HEIGHT}
        itemData={itemData}
        overscanCount={6}
      >
        {Row}
      </FixedSizeList>
    </div>
  );
}

export default memo(TransactionList);
