import http from 'node:http';
import { pathToFileURL } from 'node:url';
import type { Pool } from 'pg';
import { loadConfig, type AppConfig } from './config.ts';
import { createDbPool, initSchema } from './db.ts';
import { routeRequest } from './router.ts';

export function createServer(config: AppConfig = loadConfig(), pool: Pool = createDbPool(config)) {
  const server = http.createServer(async (req, res) => {
    try {
      await routeRequest(req, res, config, pool);
    } catch (err) {
      console.error('Unhandled request error:', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
      }
    }
  });

  server.requestTimeout = config.requestTimeoutMs;
  server.headersTimeout = config.headersTimeoutMs;

  return server;
}

const isMain =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const config = loadConfig();
  const pool = createDbPool(config);
  await initSchema(pool);

  const server = createServer(config, pool);
  server.listen(config.port, () => {
    console.log(`Server is running at http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    console.log('\nĐang đóng server và PostgreSQL pool...');
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
