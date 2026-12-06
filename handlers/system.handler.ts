import http from 'node:http';

export class PayloadTooLargeError extends Error {
  constructor() {
    super('Payload too large');
  }
}

export function sendJson(res: http.ServerResponse, statusCode: number, payload: unknown) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

export async function readJsonBody(
  req: http.IncomingMessage,
  maxBytes: number,
): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.byteLength;
    if (totalBytes > maxBytes) {
      throw new PayloadTooLargeError();
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {};
  }
  return JSON.parse(raw);
}

export function handleRoot(_req: http.IncomingMessage, res: http.ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(`Hello from Node.js ${process.version}\n`);
}

export function handleHealth(_req: http.IncomingMessage, res: http.ServerResponse) {
  sendJson(res, 200, { status: 'ok', runtime: process.version });
}

export async function handleEcho(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  maxBodyBytes: number,
) {
  try {
    const data = await readJsonBody(req, maxBodyBytes);
    sendJson(res, 200, { received: data });
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      sendJson(res, 413, { error: 'Payload too large' });
      return;
    }
    sendJson(res, 400, { error: 'Invalid JSON body' });
  }
}
