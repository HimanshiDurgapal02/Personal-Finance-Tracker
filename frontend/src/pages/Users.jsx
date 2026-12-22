import React, { useState, useEffect, useCallback } from 'react';
import client from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import Spinner from '../components/Spinner';
import { formatDate } from '../utils/format';

const ROLES = ['admin', 'user', 'read-only'];

export default function Users() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await client.get('/users', { params: { limit: 100 } });
      setUsers(res.data.users);
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.error || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const changeRole = useCallback(
    async (u, role) => {
      try {
        await client.patch(`/users/${u.id}/role`, { role });
        await load();
      } catch (err) {
        window.alert(err.response?.data?.error || 'Failed to change role');
      }
    },
    [load]
  );

  const removeUser = useCallback(
    async (u) => {
      if (!window.confirm(`Delete ${u.name} and all their transactions?`)) return;
      try {
        await client.delete(`/users/${u.id}`);
        await load();
      } catch (err) {
        window.alert(err.response?.data?.error || 'Failed to delete user');
      }
    },
    [load]
  );

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>User management</h1>
          <p className="muted">Admin-only area — change roles or remove accounts</p>
        </div>
      </div>

      {error && <div className="callout callout-error">{error}</div>}
      {loading ? (
        <Spinner label="Loading users…" />
      ) : (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Transactions</th>
                <th>Joined</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.id}</td>
                  <td>
                    {u.name} {u.id === me.id && <span className="chip chip-you">you</span>}
                  </td>
                  <td>{u.email}</td>
                  <td>
                    <select
                      value={u.role}
                      disabled={u.id === me.id}
                      onChange={(e) => changeRole(u, e.target.value)}
                      title={u.id === me.id ? 'You cannot change your own role' : 'Change role'}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>{u.transaction_count}</td>
                  <td>{formatDate(u.created_at)}</td>
                  <td>
                    <button
                      className="btn btn-icon btn-danger"
                      disabled={u.id === me.id}
                      title={u.id === me.id ? 'Cannot delete yourself' : 'Delete user'}
                      onClick={() => removeUser(u)}
                    >
                      🗑
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
