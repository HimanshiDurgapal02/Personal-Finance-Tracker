# 💸 Personal Finance Tracker

A full-stack personal finance application that lets users manage income and expenses, and explore interactive financial analytics — built with **React 18**, **Node.js/Express**, **PostgreSQL** and **Redis**.

![Tech](https://img.shields.io/badge/React-18-61dafb) ![Node](https://img.shields.io/badge/Node.js-20-339933) ![PG](https://img.shields.io/badge/PostgreSQL-17-336791) ![Redis](https://img.shields.io/badge/Redis-7-DC382D)

---

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Repository structure](#repository-structure)
- [Quick start](#quick-start)
- [Demo credentials](#demo-credentials)
- [Environment variables](#environment-variables)
- [API documentation](#api-documentation)
- [Role-based access control](#role-based-access-control)
- [Performance features](#performance-features)
- [Security](#security)

---

## Features

### 1. User authentication & RBAC
- Register / login with **JWT** bearer tokens
- Protected routes on the frontend and API
- Three roles: **admin**, **user**, **read-only**
- Backend middleware enforces permissions from JWT claims; the frontend disables
  write controls (buttons/forms) for read-only users

### 2. Transaction management
- Add / edit / delete income & expense transactions (admin & user roles)
- Categories (Food, Transport, Entertainment, Rent, …)
- Search, filter (type, category, date range), sorting and **pagination**
- Read-only users can view the list and details only

### 3. Dashboard & analytics (all roles)
- Monthly & yearly spending overview
- Category-wise expense breakdown (**pie chart**)
- Income vs expense trends (**line chart**)
- Monthly income vs expense comparison and yearly overview (**bar charts**)
- Year selector, KPI cards (income, expense, balance, savings rate)

### 4. Performance
- Route-based code splitting with `React.lazy` + `<Suspense>`
- Virtual scrolling for transaction rows (`react-window`)
- Redis caching: **analytics 15 min**, **categories 1 hour**, with invalidation
  on every write
- Rate limiting: auth **5/15 min**, transactions **100/hour**, analytics **50/hour**

---

## Tech stack

| Layer      | Technology |
|------------|------------|
| Frontend   | React 18, Vite, React Router 7, Recharts, react-window, Axios |
| Backend    | Node.js 20, Express 4 |
| Database   | PostgreSQL 17 (embedded dev option included) |
| Cache      | Redis 7 (auto in-memory fallback if unreachable) |
| Auth       | JWT (`jsonwebtoken`) + bcryptjs |
| Docs       | Swagger/OpenAPI 3 (swagger-jsdoc + swagger-ui) |
| Security   | helmet, express-validator, parameterised SQL, input sanitisation |

---

## Repository structure

```
personal-finance-tracker/
├── README.md
├── backend/
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── server.js              # bootstrap: migrate → cache → listen
│       ├── app.js                 # express wiring, security, static SPA
│       ├── config/index.js        # env + TTLs + rate-limit config
│       ├── db/                    # pool, migrate, seed, embedded PG setup
│       ├── middleware/            # auth, rbac, rate limits, validation, errors
│       ├── routes/                # auth, transactions, analytics, categories, users, metrics
│       ├── services/              # cache (Redis), transactionService, analyticsService
│       ├── utils/                 # jwt, sanitisation (XSS)
│       └── docs/openapi.js        # Swagger spec + UI mount
└── frontend/
    ├── package.json
    ├── vite.config.js             # dev proxy → backend :4000
    └── src/
        ├── App.jsx                # React.lazy routes + Suspense
        ├── contexts/              # AuthContext, ThemeContext (useContext)
        ├── api/client.js          # Axios + Bearer token interceptors
        ├── pages/                 # Login, Register, Dashboard, Transactions, Users
        ├── components/            # Layout, forms, virtualised list, 3 chart types
        ├── hooks/useDebounce.js
        └── styles.css             # light/dark themes
```

---

## Quick start

### Prerequisites
- Node.js ≥ 18 and npm
- PostgreSQL 17 **or** nothing (an embedded PostgreSQL is bundled for dev)
- Redis 7 **or** nothing (the API falls back to an in-memory cache)

### 1. Clone & install

```bash
git clone <repo-url> && cd personal-finance-tracker
cd backend  && npm install
cd ../frontend && npm install && cd ..
```

### 2. Database

**Option A — your own PostgreSQL:**

```bash
createdb finance_db
cp backend/.env.example backend/.env     # edit DATABASE_URL
```

**Option B — bundled embedded PostgreSQL (no install/root needed):**

```bash
cd backend && npm run db:setup           # starts PG on 127.0.0.1:5432
# in another terminal:
npm run db:migrate && npm run db:seed
```

### 3. Redis (optional but recommended)

```bash
redis-server --daemonize yes
# no Redis? The API logs "using in-memory fallback" and keeps working
```

### 4. Run

```bash
# terminal 1 — API + production frontend bundle
cd backend && npm start                  # http://localhost:4000

# terminal 2 — frontend dev server with hot reload (optional)
cd frontend && npm run dev               # http://localhost:5173 (proxies /api)
```

Production-style single process (what the live demo runs):

```bash
cd frontend && npm run build
cd ../backend && npm start               # serves API + built SPA on :4000
```

### 5. Seed data

```bash
cd backend && npm run db:seed
```

Creates 3 demo users, 12 categories and ~355 transactions spanning 18 months
(deterministic dataset — same data on every seed).

---

## Demo credentials

| Role | Email | Password | Can do |
|------|-------|----------|--------|
| **Admin** | `admin@demo.com` | `Admin@123` | Everything: manage all transactions, users, roles, cache metrics |
| **User** | `user@demo.com` | `User@123` | CRUD on **own** transactions + own analytics |
| **Read-only** | `viewer@demo.com` | `Viewer@123` | **View only** — transactions & dashboard, no writes |

> The login page has one-click chips that fill these credentials.

---

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `4000` | API port |
| `DATABASE_URL` | `postgresql://postgres:postgres@127.0.0.1:5432/finance_db` | Postgres connection string |
| `JWT_SECRET` | dev value | **Change in production** |
| `JWT_EXPIRES_IN` | `1d` | Token lifetime |
| `REDIS_HOST` / `REDIS_PORT` | `127.0.0.1` / `6379` | Redis endpoint |
| `CORS_ORIGIN` | `*` | Comma-separated allowed origins |

---

## API documentation

Interactive Swagger UI: **`/api-docs`** · raw spec: `/api-docs.json`

| Method | Endpoint | Roles | Notes |
|--------|----------|-------|-------|
| POST | `/api/auth/register` | public | creates a `user` role account |
| POST | `/api/auth/login` | public | returns JWT |
| GET | `/api/auth/me` | all | current profile |
| GET | `/api/transactions` | all | search/filter/sort/paginate; admin sees all rows |
| POST | `/api/transactions` | admin, user | |
| PUT | `/api/transactions/:id` | admin, user* | *user: own rows only |
| DELETE | `/api/transactions/:id` | admin, user* | *user: own rows only |
| GET | `/api/analytics` | all | cached 15 min |
| GET | `/api/categories` | all | cached 1 hour |
| POST | `/api/categories` | admin | |
| GET | `/api/users` | admin | user management |
| PATCH | `/api/users/:id/role` | admin | change roles |
| DELETE | `/api/users/:id` | admin | cannot delete self |
| GET | `/api/metrics/cache` | admin | cache effectiveness stats |

Rate-limit headers (`RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`)
are returned on every limited endpoint.

---

## Role-based access control

| Capability | admin | user | read-only |
|---|:---:|:---:|:---:|
| View transactions & dashboard | ✅ (all data) | ✅ (own) | ✅ (own) |
| Add / edit / delete transactions | ✅ (any row) | ✅ (own rows) | ❌ 403 |
| Manage users & roles | ✅ | ❌ 403 | ❌ 403 |
| Cache metrics | ✅ | ❌ 403 | ❌ 403 |
| Frontend write controls | enabled | enabled | **disabled** |

Enforcement lives in `backend/src/middleware/rbac.js` (`requireRole(...)`) using
the role claim inside the JWT, plus row-ownership checks in the service layer.

---

## Performance features

| Feature | Implementation |
|---------|----------------|
| Lazy loading | `React.lazy()` per route + `<Suspense>` spinner; Vite emits a chunk per page |
| Virtual scrolling | `react-window` `FixedSizeList` renders only visible transaction rows |
| Pagination | server-side `page`/`limit` (max 100) with total counts |
| Caching | Redis cache-aside: analytics **TTL 900 s**, categories **TTL 3600 s**; `invalidateUser()` runs on every transaction write; automatic in-memory fallback if Redis is down |
| Rate limiting | `express-rate-limit` — credential endpoints (login/register) 5/15 min, transactions 100/h, analytics 50/h |
| Compression | `compression()` gzip middleware |

**Measuring cache effectiveness** (admin token required):

```bash
curl -H "Authorization: Bearer <admin-jwt>" http://localhost:4000/api/metrics/cache
```

Example response from the live demo:

```json
{
  "cache": {
    "backend": "redis",
    "hits": 18, "misses": 6, "sets": 6,
    "invalidations": 4, "errors": 0,
    "hitRate": 75.0
  }
}
```

First analytics request after a write takes ~90–100 ms (SQL aggregates);
subsequent requests inside the TTL are served from Redis in ~2–4 ms.

---

## Security

- **SQL injection** — every statement is parameterised (`$1, $2, …`); user input
  is never concatenated into SQL. Verified against `' ; DROP TABLE users--`.
- **XSS** — React escapes all output; the API additionally strips HTML tags and
  control characters from stored text; `helmet` sets hardened HTTP headers
  (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, …).
- **Token-based API** — all protected routes require
  `Authorization: Bearer <JWT>`; tokens carry `sub`, `role` claims verified with
  `JWT_SECRET`; expiring tokens return `401` and the frontend clears the session.
  For proxies that strip the `Authorization` header, the API also accepts an
  `X-Access-Token` header and an `access_token` query parameter (retried
  automatically by the client), and access logs redact the token.
- **Rate limiting** — brute-force protection on auth (5/15 min).
- **Payload limits** — JSON bodies capped at 10 kb; validation via
  `express-validator` on every write endpoint.
- **Row-level tenancy** — non-admin users can only touch their own rows
  (checked in the service layer even when a valid token is presented).

---

## Decisions & trade-offs

- **Embedded PostgreSQL for local dev** — `npm start` works on a clean machine
  with no database installed; real deployments just set `DATABASE_URL` instead.
- **Redis with in-memory fallback** — the API keeps working when Redis is not
  running locally, while still caching analytics (15 min) and categories (1 h)
  with invalidation on every write.
- **API pagination + virtual scrolling together** — the server pages the data
  (25/page) and the UI windows the rows, so the list stays smooth even with
  thousands of transactions.
- **RBAC from JWT claims** — one middleware checks the role carried by the
  token, so API and UI always agree on what each role may do.

## What I'd improve with more time

- Automated tests (auth and transactions first)
- Short-lived access tokens with refresh-token rotation
- Infinite scroll instead of numbered pagination
- Friendlier error toasts with automatic retry on the frontend

---

## Deliverables checklist

- [x] Well-organised repository with clear README and separate `frontend/` + `backend/`
- [x] Meaningful commit history showing development progress
- [x] API documentation (Swagger/OpenAPI) at `/api-docs`
- [x] Setup instructions for local development
- [x] Working application with full functionality
- [x] Demo credentials for admin, user and read-only roles
- [x] Performance metrics showing caching effectiveness (`/api/metrics/cache`)
