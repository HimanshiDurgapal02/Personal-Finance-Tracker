const app = require('./app');
const config = require('./config');
const { migrate } = require('./db/migrate');
const cache = require('./services/cache');

async function bootstrap() {
  // 1. Ensure schema exists (idempotent)
  await migrate();

  // 2. Connect cache layer (Redis with in-memory fallback)
  cache.connect();

  // 3. Listen
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`\n  Personal Finance Tracker API`);
    console.log(`  → http://localhost:${config.port}`);
    console.log(`  → API docs: http://localhost:${config.port}/api-docs`);
    console.log(`  → mode: ${config.env}\n`);
  });

  const shutdown = async () => {
    console.log('\nShutting down...');
    server.close();
    await cache.shutdown();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
