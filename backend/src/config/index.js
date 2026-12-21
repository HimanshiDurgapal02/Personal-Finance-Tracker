require('dotenv').config();

const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '4000', 10),
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@127.0.0.1:5432/finance_db',
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-only-secret',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  },
  redis: {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },
  corsOrigins: (process.env.CORS_ORIGIN || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  cacheTtl: {
    analytics: 15 * 60, // 15 minutes (per assignment)
    categories: 60 * 60, // 1 hour (per assignment)
  },
  rateLimit: {
    auth: { windowMs: 15 * 60 * 1000, limit: 5 }, // 5 / 15 min
    transactions: { windowMs: 60 * 60 * 1000, limit: 100 }, // 100 / hour
    analytics: { windowMs: 60 * 60 * 1000, limit: 50 }, // 50 / hour
    general: { windowMs: 15 * 60 * 1000, limit: 500 },
  },
};

module.exports = config;
