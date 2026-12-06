import { Pool } from 'pg';
import type { AppConfig } from './config.ts';

export function createDbPool(config: AppConfig) {
  const pool = new Pool({
    connectionString: config.databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  pool.on('error', (err) => {
    console.error('Lỗi bất ngờ trên PostgreSQL pool:', err);
  });

  return pool;
}
