const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');

const config = require('./config');
const { generalLimiter, authLimiter, transactionLimiter, analyticsLimiter } = require('./middleware/rateLimiter');
const errorHandler = require('./middleware/errorHandler');
const { mount: mountSwagger } = require('./docs/openapi');

const authRoutes = require('./routes/auth');
const transactionRoutes = require('./routes/transactions');
const analyticsRoutes = require('./routes/analytics');
const categoryRoutes = require('./routes/categories');
const userRoutes = require('./routes/users');
const metricsRoutes = require('./routes/metrics');

const app = express();

// Behind the preview proxy we trust one hop so rate-limiting sees real IPs.
app.set('trust proxy', 1);

// --- Security middleware ---------------------------------------------------
// helmet: hardens HTTP headers (XSS, clickjacking, MIME sniffing, etc.)
// CORS + parameterised SQL + input sanitisation + JWT complete the picture.
app.use(
  helmet({
    contentSecurityPolicy: false, // Swagger UI requires inline styles/scripts
    crossOriginEmbedderPolicy: false,
  })
);
app.use(cors({ origin: config.corsOrigins === '*' ? true : config.corsOrigins }));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
app.use(compression());
if (config.env !== 'test') {
  // Never write tokens into access logs
  morgan.token('url', (req) =>
    String(req.originalUrl).replace(/([?&])access_token=[^&]*/, '$1access_token=***')
  );
  app.use(morgan(config.env === 'production' ? 'combined' : 'dev'));
}

// --- Rate limiting ---------------------------------------------------------
// Auth credential endpoints (login/register) get the strict 5/15 min limit —
// applied per-route in routes/auth.js so that token-bearing reads like
// GET /auth/me (fired on every page load) do not consume login attempts.
app.use('/api', generalLimiter);
app.use('/api/transactions', transactionLimiter);
app.use('/api/analytics', analyticsLimiter);

// --- API routes -----------------------------------------------------------
app.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

app.use('/api/auth', authRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/users', userRoutes);
app.use('/api/metrics', metricsRoutes);

// --- Swagger / OpenAPI ----------------------------------------------------
mountSwagger(app);

// --- Static frontend (production build) -----------------------------------
const distDir = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^\/(?!api|api-docs|health).*/, (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler);

module.exports = app;
