import test from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { loadConfig } from './config.ts';
import { createDbPool, initSchema } from './db.ts';
import { createServer } from './server.ts';

async function withApp(run: (baseUrl: string, pool: Pool) => Promise<void>) {
  const config = loadConfig();
  const pool = createDbPool(config);
  await initSchema(pool);
  await pool.query('TRUNCATE TABLE task_logs, tasks RESTART IDENTITY');

  const server = createServer(config, pool);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  const address = server.address();
  assert(address && typeof address === 'object');

  try {
    await run(`http://127.0.0.1:${address.port}`, pool);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    await pool.end();
  }
}

test('Tạo và cập nhật task ghi nhận log đồng bộ qua transaction', async () => {
  await withApp(async (baseUrl, pool) => {
    const createRes = await fetch(`${baseUrl}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Học Transaction trong PostgreSQL' }),
    });
    assert.equal(createRes.status, 201);

    const toggleRes = await fetch(`${baseUrl}/tasks/1`, { method: 'PATCH' });
    assert.equal(toggleRes.status, 200);

    const { rows: logs } = await pool.query(
      'SELECT task_id, action FROM task_logs ORDER BY id ASC',
    );
    assert.deepEqual(logs, [
      { task_id: 1, action: 'CREATED' },
      { task_id: 1, action: 'COMPLETED' },
    ]);
  });
});

test('GET /tasks hỗ trợ phân trang và lọc theo completed', async () => {
  await withApp(async (baseUrl) => {
    for (const title of ['Task 1', 'Task 2', 'Task 3']) {
      await fetch(`${baseUrl}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
    }
    await fetch(`${baseUrl}/tasks/2`, { method: 'PATCH' });

    const pageRes = await fetch(`${baseUrl}/tasks?page=1&limit=2`);
    const pageBody = await pageRes.json();
    assert.equal(pageBody.tasks.length, 2);
    assert.equal(pageBody.pagination.total, 3);
    assert.equal(pageBody.pagination.totalPages, 2);

    const completedRes = await fetch(`${baseUrl}/tasks?completed=true`);
    const completedBody = await completedRes.json();
    assert.equal(completedBody.tasks.length, 1);
    assert.equal(completedBody.tasks[0].title, 'Task 2');
  });
});
