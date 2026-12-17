/**
 * Danh sách API HTTP mà Web gọi. Mỗi lệnh chỉ chuyển tiếp xuống hàm send...() của
 * tính năng tương ứng, hàm đó publish MQTT xuống ESP32.
 *
 *   GET  /api/health                         kiểm tra backend còn chạy (dùng cho Render)
 *   GET  /api/status                         toàn bộ trạng thái (JSON)
 *   GET  /api/events                         luồng realtime SSE (xem api/events.js)
 *   GET  /api/history/env?minutes=60         số liệu môi trường đã lưu trong database
 *   GET  /api/history/events?feature=parking&limit=100   sự kiện đã lưu (feature bỏ trống = tất cả)
 *   GET  /api/history/audit?user=<id>&limit=100   ai đã thao tác gì (cần đăng nhập)
 *   GET  /api/notify/status      email đã cấu hình chưa, giờ gửi báo cáo   (cần đăng nhập)
 *   POST /api/notify/report      gửi báo cáo ngay tới email của mọi tài khoản
 *   POST /api/auth/register | /api/auth/login, GET /api/auth/me   (xem api/auth.js)
 *   POST /api/chat              { messages }   chatbot (xem api/chat.js)
 *
 *   Các lệnh /api/cmd/... và /api/chat cần đăng nhập (header Authorization: Bearer <token>)
 *   POST /api/cmd/fan           { on: true|false } hoặc { mode: 'auto'|'manual' }
 *   POST /api/cmd/fire/off      tắt báo cháy
 *   POST /api/cmd/siren         { enabled: true|false }
 *   POST /api/cmd/light/<id>    { on } hoặc { mode }   (id = A1..D5)
 *   POST /api/cmd/light/all     { mode: 'auto' } hoặc { mode: 'manual', on }
 */
import { getSnapshot } from './snapshot.js';
import { handleAuthRoute } from './auth.js';
import { handleChat } from './chat.js';
import { getBrokerStatus, publishJson } from '../core/mqttClient.js';
import { TOPICS } from '../config/topics.js';
import { isDbEnabled } from '../storage/db.js';
import { getEnvHistory, getEvents, getAudit, getUsers, getLastConfig, saveEvent } from '../storage/history.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { getNotifyStatus, sendDailyReport } from '../features/notify/notify.backend.js';
import { sendFanOn, sendFanMode } from '../features/fan/fan.backend.js';
import { sendTurnOffAlarm, sendSetSiren } from '../features/fire/fire.backend.js';
import { sendLightCommand, sendAllLightsCommand } from '../features/lighting/lighting.backend.js';

const CONFIG_KEYS = ['gasFanOn', 'gasFanOff', 'gasFire', 'airFanOn', 'airFanOff', 'tempFire', 'lightHoldMs'];

// Ngưỡng mặc định của firmware, dùng làm "giá trị trước" khi chưa từng đổi
const CONFIG_DEFAULTS = { ...Object.fromEntries(CONFIG_KEYS.map(k => [k, THRESHOLDS[k]])), lightHoldMs: 3000 };

/** Gửi ngưỡng mới xuống ESP32 và ghi lại ai đổi, giá trị trước / sau của từng ngưỡng. */
async function sendConfig(body, userId) {
  const payload = {};
  for (const key of CONFIG_KEYS) {
    if (typeof body?.[key] === 'number' && Number.isFinite(body[key])) {
      payload[key] = body[key];
    }
  }
  if (Object.keys(payload).length === 0) return false;
  const before = { ...CONFIG_DEFAULTS, ...(await getLastConfig()) };
  const ok = publishJson(TOPICS.cmdConfig, payload);
  if (ok) {
    const changes = Object.fromEntries(Object.entries(payload)
      .filter(([k, v]) => before[k] !== v)
      .map(([k, v]) => [k, { from: before[k] ?? null, to: v }]));
    saveEvent('config', 'command', null, { changes, after: { ...before, ...payload } }, userId);
  }
  return ok;
}

// Mỗi handler trả về true/false: lệnh đã được publish xuống MQTT hay chưa. uid = tài khoản gửi lệnh
const commands = {
  fan: (body, uid) => ('on' in body ? sendFanOn(body.on, uid) : sendFanMode(body.mode, uid)),
  'fire/off': (body, uid) => sendTurnOffAlarm(uid),
  siren: (body, uid) => sendSetSiren(body.enabled, uid),
  'light/all': (body, uid) => sendAllLightsCommand(body.mode, body.on, uid),
  config: (body, uid) => sendConfig(body, uid),
};

import { randomUUID } from 'node:crypto';
const streamTickets = new Set();
const needLogin = { status: 401, data: { error: 'Cần đăng nhập để thực hiện thao tác này' } };

// Đọc số nguyên từ query string, giới hạn trong [min, max]
const intParam = (params, key, def, min, max) => {
  const n = Number.parseInt(params.get(key), 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/**
 * @param {{ method: string, path: string, params: URLSearchParams, body: object, auth: { uid: number } | null }} req
 * @returns {Promise<{ status: number, data?: object, stream?: true }>}
 */
export async function handleRoute({ method, path, params, body, auth }) {
  const privateMode = process.env.GARAGE_PRIVATE === 'true';
  if (privateMode && path === '/api/auth/register') {
    return { status: 403, data: { error: 'Máy chủ chỉ cho phép tài khoản đã được cấp.' } };
  }
  // EventSource không gửi được Bearer header. Cấp vé dùng một lần, hết hạn sau 30 giây.
  if (method === 'POST' && path === '/api/stream-ticket') {
    if (!auth) return needLogin;
    const ticket = randomUUID();
    streamTickets.add(ticket);
    setTimeout(() => streamTickets.delete(ticket), 30000).unref();
    return { status: 200, data: { ticket } };
  }
  if (path.startsWith('/api/auth/')) {
    return (await handleAuthRoute({ method, path, body, auth })) ?? { status: 404, data: { error: 'Not found' } };
  }
  if (method === 'POST' && path === '/api/chat') return auth ? handleChat(body) : needLogin;

  if (path.startsWith('/api/notify/')) {
    if (!auth) return needLogin;
    if (method === 'GET' && path === '/api/notify/status') return { status: 200, data: getNotifyStatus() };
    if (!(method === 'POST' && path === '/api/notify/report')) return { status: 404, data: { error: 'Not found' } };
    const r = await sendDailyReport({ userId: auth.uid, manual: true });
    return r.ok ? { status: 200, data: r } : { status: 502, data: { error: r.error } };
  }

  if (method === 'GET' && path === '/api/health') {
    return { status: 200, data: { ok: true, broker: getBrokerStatus().connected, db: isDbEnabled() } };
  }
  if (privateMode && !auth) {
    if (method === 'GET' && path === '/api/events' && streamTickets.delete(params.get('ticket'))) {
      return { stream: true };
    }
    return needLogin;
  }
  if (method === 'GET' && path === '/api/status') return { status: 200, data: getSnapshot() };
  if (method === 'GET' && path === '/api/events') return { stream: true };

  if (method === 'GET' && path.startsWith('/api/history/')) {
    if (!isDbEnabled()) return { status: 503, data: { error: 'Backend chưa nối database (DATABASE_URL)' } };
    if (path === '/api/history/env') {
      return { status: 200, data: await getEnvHistory(intParam(params, 'minutes', 60, 1, 43200)) };
    }
    if (path === '/api/history/events') {
      const feature = params.get('feature') || null;
      return { status: 200, data: await getEvents({ feature, limit: intParam(params, 'limit', 100, 1, 1000) }) };
    }
    // Nhật ký thao tác có email người dùng: chỉ cho tài khoản đã đăng nhập xem
    if (path === '/api/history/audit') {
      if (!auth) return needLogin;
      const user = Number.parseInt(params.get('user'), 10);
      return { status: 200, data: {
        items: await getAudit({ userId: Number.isFinite(user) ? user : null, limit: intParam(params, 'limit', 100, 1, 500) }),
        users: await getUsers(),
      } };
    }
  }

  if (method === 'POST' && path.startsWith('/api/cmd/')) {
    if (!auth) return needLogin;
    const name = path.slice('/api/cmd/'.length);
    const run = (Object.hasOwn(commands, name) ? commands[name] : null)
      ?? (name.startsWith('light/') ? (b, uid) => sendLightCommand(name.slice('light/'.length), b, uid) : null);
    if (!run) return { status: 404, data: { error: 'Không có lệnh này' } };
    if (!getBrokerStatus().connected) return { status: 503, data: { error: 'Backend chưa kết nối MQTT broker' } };
    const ok = await run(body, auth.uid);
    return ok ? { status: 200, data: { ok } } : { status: 400, data: { error: 'Lệnh sai định dạng' } };
  }

  return { status: 404, data: { error: 'Not found' } };
}
