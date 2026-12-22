import React, { useState, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const submit = useCallback(
    async (e) => {
      e.preventDefault();
      setError('');
      setBusy(true);
      try {
        await register(form.name.trim(), form.email.trim(), form.password);
        navigate('/dashboard', { replace: true });
      } catch (err) {
        const data = err.response?.data;
        setError(data?.details?.[0]?.message || data?.error || 'Registration failed');
      } finally {
        setBusy(false);
      }
    },
    [form, register, navigate]
  );

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">💸 FinanceTracker</div>
        <h1>Create your account</h1>
        <p className="muted">Start tracking your finances in minutes</p>

        <form className="form" onSubmit={submit}>
          <label className="field">
            <span>Full name</span>
            <input
              name="name"
              value={form.name}
              onChange={onChange}
              placeholder="Asha Sharma"
              minLength={2}
              required
            />
          </label>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={onChange}
              placeholder="you@example.com"
              required
            />
          </label>
          <label className="field">
            <span>Password (6+ characters)</span>
            <input
              type="password"
              name="password"
              value={form.password}
              onChange={onChange}
              placeholder="••••••••"
              minLength={6}
              required
            />
          </label>

          {error && <div className="callout callout-error">{error}</div>}

          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Creating…' : 'Create account'}
          </button>
        </form>

        <p className="muted auth-alt">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
