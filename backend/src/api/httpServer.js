/**
 * Máy chủ HTTP cho Web: đọc request, gắn header CORS, rồi giao cho api/routes.js.
 * CORS mở cho mọi nguồn để dashboard trên Vercel (hoặc localhost:5173) gọi được.
 */
import http from 'node:http';
import { handleRoute } from './routes.js';
import { openEventStream } from './events.js';
import { safeParseJson } from '../core/mqttClient.js';
import { verifyAuthHeader } from './auth.js';

const MAX_BODY = 64 * 1024; // 64 KB là đủ cho mọi API

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  // Chrome hỏi thêm header này khi trang HTTPS công khai (Vercel) gọi vào máy trong mạng nội bộ
  'Access-Control-Allow-Private-Network': 'true',
};

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > MAX_BODY) { req.destroy(); resolve({}); }
    });
    req.on('end', () => resolve(safeParseJson(body) ?? {}));
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { ...CORS, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

export function startHttpServer(port) {
  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS);
      return res.end();
    }

    const url = new URL(req.url, 'http://localhost');
    const body = req.method === 'POST' ? await readJsonBody(req) : {};
    const auth = verifyAuthHeader(req.headers.authorization); // null nếu chưa đăng nhập
    const out = await handleRoute({ method: req.method, path: url.pathname, params: url.searchParams, body, auth });

    if (out.stream) return openEventStream(req, res, CORS);
    return sendJson(res, out.status, out.data);
  });

  server.listen(port, () => {
    console.log(`[HTTP] API đang chạy tại http://localhost:${port}/api/status`);
  });
  return server;
}
