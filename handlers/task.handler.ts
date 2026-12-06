import http from 'node:http';
import type { Pool } from 'pg';
import {
  PayloadTooLargeError,
  readJsonBody,
  sendJson,
} from './system.handler.ts';

export async function handleListTasks(
  _req: http.IncomingMessage,
  res: http.ServerResponse,
  pool: Pool,
) {
  const { rows } = await pool.query(
    'SELECT id, title, completed, created_at FROM tasks ORDER BY id ASC',
  );
  sendJson(res, 200, { tasks: rows });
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

  const { rows } = await pool.query(
    'INSERT INTO tasks (title) VALUES ($1) RETURNING id, title, completed, created_at',
    [title],
  );
  sendJson(res, 201, { task: rows[0] });
}

export async function handleToggleTask(
  _req: http.IncomingMessage,
  res: http.ServerResponse,
  pool: Pool,
  taskId: number,
) {
  const { rows } = await pool.query(
    'UPDATE tasks SET completed = NOT completed WHERE id = $1 RETURNING id, title, completed, created_at',
    [taskId],
  );

  if (rows.length === 0) {
    sendJson(res, 404, { error: 'Task not found' });
    return;
  }

  sendJson(res, 200, { task: rows[0] });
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
