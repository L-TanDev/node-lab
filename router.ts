import http from 'node:http';
import type { Pool } from 'pg';
import type { AppConfig } from './config.ts';
import {
  handleEcho,
  handleHealth,
  handleRoot,
  sendJson,
} from './handlers/system.handler.ts';
import {
  handleCreateTask,
  handleDeleteTask,
  handleListTasks,
  handleToggleTask,
} from './handlers/task.handler.ts';

export async function routeRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  config: AppConfig,
  pool: Pool,
) {
  const method = req.method ?? 'GET';
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;

  if (method === 'GET' && pathname === '/') {
    handleRoot(req, res);
    return;
  }

  if (method === 'GET' && pathname === '/health') {
    handleHealth(req, res);
    return;
  }

  if (method === 'GET' && pathname === '/ready') {
    try {
      await pool.query('SELECT 1');
      sendJson(res, 200, { status: 'ready', db: 'connected' });
    } catch {
      sendJson(res, 503, { status: 'not_ready', db: 'disconnected' });
    }
    return;
  }

  if (method === 'POST' && pathname === '/echo') {
    await handleEcho(req, res, config.maxBodyBytes);
    return;
  }

  if (method === 'GET' && pathname === '/tasks') {
    await handleListTasks(req, res, pool);
    return;
  }

  if (method === 'POST' && pathname === '/tasks') {
    await handleCreateTask(req, res, pool, config.maxBodyBytes);
    return;
  }

  const taskMatch = pathname.match(/^\/tasks\/(\d+)$/);
  if (taskMatch) {
    const taskId = Number(taskMatch[1]);
    if (method === 'PATCH') {
      await handleToggleTask(req, res, pool, taskId);
      return;
    }
    if (method === 'DELETE') {
      await handleDeleteTask(req, res, pool, taskId);
      return;
    }
  }

  sendJson(res, 404, { error: 'Not Found' });
}
