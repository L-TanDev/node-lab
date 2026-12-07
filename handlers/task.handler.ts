import http from 'node:http';
import type { Pool } from 'pg';
import {
  PayloadTooLargeError,
  readJsonBody,
  sendJson,
} from './system.handler.ts';

export async function handleListTasks(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pool: Pool,
) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const limitParam = Number(url.searchParams.get('limit') ?? 10);
  const pageParam = Number(url.searchParams.get('page') ?? 1);
  const completedParam = url.searchParams.get('completed');

  const limit = Number.isInteger(limitParam) && limitParam > 0 && limitParam <= 50 ? limitParam : 10;
  const page = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;
  const offset = (page - 1) * limit;

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (completedParam === 'true' || completedParam === 'false') {
    params.push(completedParam === 'true');
    conditions.push(`completed = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countQuery = `SELECT COUNT(*)::int AS total FROM tasks ${whereClause}`;
  const countResult = await pool.query(countQuery, params);
  const total: number = countResult.rows[0].total;

  params.push(limit, offset);
  const dataQuery = `
    SELECT id, title, completed, created_at
    FROM tasks
    ${whereClause}
    ORDER BY id ASC
    LIMIT $${params.length - 1} OFFSET $${params.length}
  `;
  const { rows } = await pool.query(dataQuery, params);

  sendJson(res, 200, {
    tasks: rows,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}

export async function handleCreateTask(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pool: Pool,
  maxBodyBytes: number,
) {
  let body: unknown;
  try {
    body = await readJsonBody(req, maxBodyBytes);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      sendJson(res, 413, { error: 'Payload too large' });
      return;
    }
    sendJson(res, 400, { error: 'Invalid JSON body' });
    return;
  }

  const title =
    typeof body === 'object' && body !== null && 'title' in body
      ? String((body as { title: unknown }).title).trim()
      : '';

  if (!title || title.length > 200) {
    sendJson(res, 400, { error: 'title là bắt buộc và tối đa 200 ký tự' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      'INSERT INTO tasks (title) VALUES ($1) RETURNING id, title, completed, created_at',
      [title],
    );
    const createdTask = rows[0];

    await client.query(
      'INSERT INTO task_logs (task_id, action) VALUES ($1, $2)',
      [createdTask.id, 'CREATED'],
    );

    await client.query('COMMIT');
    sendJson(res, 201, { task: createdTask });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function handleToggleTask(
  _req: http.IncomingMessage,
  res: http.ServerResponse,
  pool: Pool,
  taskId: number,
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      'UPDATE tasks SET completed = NOT completed WHERE id = $1 RETURNING id, title, completed, created_at',
      [taskId],
    );

    if (rows.length === 0) {
      await client.query('ROLLBACK');
      sendJson(res, 404, { error: 'Task not found' });
      return;
    }

    const updatedTask = rows[0];
    await client.query(
      'INSERT INTO task_logs (task_id, action) VALUES ($1, $2)',
      [updatedTask.id, updatedTask.completed ? 'COMPLETED' : 'REOPENED'],
    );

    await client.query('COMMIT');
    sendJson(res, 200, { task: updatedTask });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function handleDeleteTask(
  _req: http.IncomingMessage,
  res: http.ServerResponse,
  pool: Pool,
  taskId: number,
) {
  const { rowCount } = await pool.query('DELETE FROM tasks WHERE id = $1', [
    taskId,
  ]);

  if (!rowCount) {
    sendJson(res, 404, { error: 'Task not found' });
    return;
  }

  sendJson(res, 200, { deleted: true, id: taskId });
}
