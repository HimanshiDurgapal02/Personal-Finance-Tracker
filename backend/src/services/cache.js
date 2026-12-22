/**
 * Cache service with Redis primary store and an automatic in-memory
 * fallback, so the application keeps working even when Redis is down.
 *
 * TTLs:
 *   - analytics : 15 minutes
 *   - categories: 1 hour
 *
 * Cache invalidation happens on every transaction mutation via
 * `invalidateUser(userId)` which drops that user's analytics keys.
 */
const Redis = require('ioredis');
const config = require('../config');

const stats = {
  backend: 'memory', // 'redis' | 'memory'
  hits: 0,
  misses: 0,
  sets: 0,
  invalidations: 0,
  errors: 0,
  startedAt: Date.now(),
};

let client = null;
/** @type {Map<string, {value: string, expiresAt: number|null}>} */
const memoryStore = new Map();

function connect() {
  try {
    const options = {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy: (times) => (times > 2 ? null : 1000),
      enableOfflineQueue: false,
      connectTimeout: 2000,
    };
    client = config.redis.url
      ? new Redis(config.redis.url, options)
      : new Redis({ host: config.redis.host, port: config.redis.port, ...options });
    client.on('ready', () => {
      stats.backend = 'redis';
      console.log('[cache] connected to Redis');
    });
    client.on('error', (err) => {
      stats.errors += 1;
      if (stats.backend === 'redis') {
        stats.backend = 'memory';
        console.warn('[cache] Redis error, using memory fallback:', err.message);
      }
    });
    client.connect().catch(() => {
      stats.backend = 'memory';
      console.warn('[cache] Redis unreachable, using in-memory fallback');
    });
  } catch (err) {
    stats.errors += 1;
    stats.backend = 'memory';
    console.warn('[cache] Redis unavailable, using in-memory fallback:', err.message);
  }
}

function memoryGet(key) {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt && entry.expiresAt < Date.now()) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
}

async function get(key) {
  try {
    if (stats.backend === 'redis' && client) {
      const value = await client.get(key);
      if (value === null) {
        stats.misses += 1;
        return null;
      }
      stats.hits += 1;
      return value;
    }
  } catch (err) {
    stats.errors += 1;
  }
  const value = memoryGet(key);
  if (value === null) {
    stats.misses += 1;
    return null;
  }
  stats.hits += 1;
  return value;
}

async function set(key, value, ttlSeconds) {
  stats.sets += 1;
  try {
    if (stats.backend === 'redis' && client) {
      if (ttlSeconds) await client.set(key, value, 'EX', ttlSeconds);
      else await client.set(key, value);
      return;
    }
  } catch (err) {
    stats.errors += 1;
  }
  memoryStore.set(key, {
    value,
    expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
  });
}

async function del(...keys) {
  if (!keys.length) return;
  try {
    if (stats.backend === 'redis' && client) {
      await client.del(...keys);
      return;
    }
  } catch (err) {
    stats.errors += 1;
  }
  keys.forEach((k) => memoryStore.delete(k));
}

/** Delete every key matching a pattern (e.g. `analytics:12:*`). */
async function delPattern(pattern) {
  stats.invalidations += 1;
  try {
    if (stats.backend === 'redis' && client) {
      let cursor = '0';
      do {
        const [next, keys] = await client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = next;
        if (keys.length) await client.del(...keys);
      } while (cursor !== '0');
      return;
    }
  } catch (err) {
    stats.errors += 1;
  }
  const regex = new RegExp(
    `^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`
  );
  for (const key of [...memoryStore.keys()]) {
    if (regex.test(key)) memoryStore.delete(key);
  }
}

/** Cache-aside helper: return cached JSON or compute, store and return. */
async function wrap(key, ttlSeconds, producer) {
  const cached = await get(key);
  if (cached !== null) {
    try {
      return JSON.parse(cached);
    } catch {
      /* corrupt entry - recompute */
    }
  }
  const fresh = await producer();
  await set(key, JSON.stringify(fresh), ttlSeconds);
  return fresh;
}

/** Drop all cached analytics data for one user (called on every write). */
async function invalidateUser(userId) {
  await delPattern(`analytics:${userId}:*`);
}

function getStats() {
  const total = stats.hits + stats.misses;
  return {
    ...stats,
    memoryKeys: memoryStore.size,
    hitRate: total === 0 ? 0 : Math.round((stats.hits / total) * 1000) / 10,
    uptimeSeconds: Math.round((Date.now() - stats.startedAt) / 1000),
  };
}

async function shutdown() {
  try {
    if (client) await client.quit();
  } catch {
    /* ignore */
  }
}

module.exports = { connect, get, set, del, delPattern, wrap, invalidateUser, getStats, shutdown };
