import React from 'react';
import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="auth-screen">
      <div className="auth-card center">
        <div className="auth-brand">💸 FinanceTracker</div>
        <h1>404</h1>
        <p className="muted">That page doesn't exist.</p>
        <Link className="btn btn-primary" to="/dashboard">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
