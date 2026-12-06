import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from './config.ts';
import { createDbPool, initSchema } from './db.ts';
import { createServer } from './server.ts';

async function withApp(run: (baseUrl: string) => Promise<void>) {
  const config = loadConfig();
  const pool = createDbPool(config);
  await initSchema(pool);
  await pool.query('TRUNCATE TABLE tasks RESTART IDENTITY');

  const server = createServer(config, pool);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  const address = server.address();
  assert(address && typeof address === 'object');

  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    await pool.end();
  }
}

test('GET /ready xác nhận kết nối PostgreSQL thành công', async () => {
  await withApp(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/ready`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.status, 'ready');
    assert.equal(body.db, 'connected');
  });
});

test('CRUD /tasks hoạt động đầy đủ với PostgreSQL', async () => {
  await withApp(async (baseUrl) => {
    // 1. Tạo task mới
    const createRes = await fetch(`${baseUrl}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Ôn tập Node.js + Docker' }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.task.id, 1);
    assert.equal(created.task.completed, false);

    // 2. Lấy danh sách
    const listRes = await fetch(`${baseUrl}/tasks`);
    const listed = await listRes.json();
    assert.equal(listRes.status, 200);
    assert.equal(listed.tasks.length, 1);

    // 3. Đổi trạng thái completed
    const toggleRes = await fetch(`${baseUrl}/tasks/1`, { method: 'PATCH' });
    const toggled = await toggleRes.json();
    assert.equal(toggleRes.status, 200);
    assert.equal(toggled.task.completed, true);

    // 4. Xóa task
    const delRes = await fetch(`${baseUrl}/tasks/1`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);

    // 5. Xóa lại lần nữa trả 404
    const delAgainRes = await fetch(`${baseUrl}/tasks/1`, { method: 'DELETE' });
    assert.equal(delAgainRes.status, 404);
  });
});
