import React, { useState, useCallback } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const DEMO = [
  { label: 'Admin', email: 'admin@demo.com', password: 'Admin@123' },
  { label: 'User', email: 'user@demo.com', password: 'User@123' },
  { label: 'Read-only', email: 'viewer@demo.com', password: 'Viewer@123' },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = useCallback(
    async (e) => {
      e.preventDefault();
      setError('');
      setBusy(true);
      try {
        await login(email.trim(), password);
        navigate(location.state?.from || '/dashboard', { replace: true });
      } catch (err) {
        const data = err.response?.data;
        setError(data?.message || data?.error || 'Login failed');
      } finally {
        setBusy(false);
      }
    },
    [email, password, login, navigate, location]
  );

  const fillDemo = (d) => {
    setEmail(d.email);
    setPassword(d.password);
    setError('');
  };

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">💸 FinanceTracker</div>
        <h1>Welcome back</h1>
        <p className="muted">Sign in to manage your income & expenses</p>

        <form className="form" onSubmit={submit}>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </label>

          {error && <div className="callout callout-error">{error}</div>}

          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="demo-box">
          <span className="demo-title">Demo credentials (click to fill):</span>
          <div className="demo-chips">
            {DEMO.map((d) => (
              <button key={d.label} type="button" className="chip-btn" onClick={() => fillDemo(d)}>
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <p className="muted auth-alt">
          No account? <Link to="/register">Create one</Link>
        </p>
      </div>
    </div>
  );
}
