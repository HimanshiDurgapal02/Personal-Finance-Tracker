import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

const ROLE_LABEL = { admin: 'Admin', user: 'User', 'read-only': 'Read-only' };

export default function Layout() {
  const { user, logout, hasRole } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <span className="brand">💸 FinanceTracker</span>
          <nav className="main-nav">
            <NavLink to="/dashboard">Dashboard</NavLink>
            <NavLink to="/transactions">Transactions</NavLink>
            {hasRole('admin') && <NavLink to="/users">Users</NavLink>}
          </nav>
        </div>
        <div className="topbar-right">
          <span className={`role-badge role-${user?.role}`} title="Your role">
            {ROLE_LABEL[user?.role] || user?.role}
          </span>
          <span className="user-name">{user?.name}</span>
          <button
            className="btn btn-ghost"
            onClick={toggleTheme}
            title="Toggle theme"
            aria-label="Toggle theme"
          >
            {theme === 'light' ? '🌙' : '☀️'}
          </button>
          <button className="btn btn-outline" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className="page">
        <Outlet />
      </main>

      <footer className="footer">
        Personal Finance Tracker · React + Express + PostgreSQL + Redis
      </footer>
    </div>
  );
}
