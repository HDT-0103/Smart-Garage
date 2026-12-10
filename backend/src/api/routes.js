/**
 * Danh sách API HTTP mà Web gọi. Mỗi lệnh chỉ chuyển tiếp xuống hàm send...() của
 * tính năng tương ứng, hàm đó publish MQTT xuống ESP32.
 *
 *   GET  /api/health                         kiểm tra backend còn chạy (dùng cho Render)
 *   GET  /api/status                         toàn bộ trạng thái (JSON)
 *   GET  /api/events                         luồng realtime SSE (xem api/events.js)
 *   GET  /api/history/env?minutes=60         số liệu môi trường đã lưu trong database
 *   GET  /api/history/events?feature=parking&limit=100   sự kiện đã lưu (feature bỏ trống = tất cả)
 *   POST /api/cmd/fan           { on: true|false } hoặc { mode: 'auto'|'manual' }
 *   POST /api/cmd/fire/off      tắt báo cháy
 *   POST /api/cmd/siren         { enabled: true|false }
 *   POST /api/cmd/light/<id>    { on } hoặc { mode }   (id = A1..D5)
 *   POST /api/cmd/light/all     { mode: 'auto' } hoặc { mode: 'manual', on }
 */
import { getSnapshot } from './snapshot.js';
import { getBrokerStatus, publishJson } from '../core/mqttClient.js';
import { TOPICS } from '../config/topics.js';
import { isDbEnabled } from '../storage/db.js';
import { getEnvHistory, getEvents } from '../storage/history.js';
import { sendFanOn, sendFanMode } from '../features/fan/fan.backend.js';
import { sendTurnOffAlarm, sendSetSiren } from '../features/fire/fire.backend.js';
import { sendLightCommand, sendAllLightsCommand } from '../features/lighting/lighting.backend.js';

const CONFIG_KEYS = ['gasFanOn', 'gasFanOff', 'gasFire', 'airFanOn', 'airFanOff', 'tempFire', 'lightHoldMs'];

function sendConfig(body) {
  const payload = {};
  for (const key of CONFIG_KEYS) {
    if (typeof body?.[key] === 'number' && Number.isFinite(body[key])) {
      payload[key] = body[key];
    }
  }
  return Object.keys(payload).length > 0 && publishJson(TOPICS.cmdConfig, payload);
}

// Mỗi handler trả về true/false: lệnh đã được publish xuống MQTT hay chưa
const commands = {
  fan: body => ('on' in body ? sendFanOn(body.on) : sendFanMode(body.mode)),
  'fire/off': () => sendTurnOffAlarm(),
  siren: body => sendSetSiren(body.enabled),
  'light/all': body => sendAllLightsCommand(body.mode, body.on),
  config: body => sendConfig(body),
};

// Đọc số nguyên từ query string, giới hạn trong [min, max]
const intParam = (params, key, def, min, max) => {
  const n = Number.parseInt(params.get(key), 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/**
 * @param {{ method: string, path: string, params: URLSearchParams, body: object }} req
 * @returns {Promise<{ status: number, data?: object, stream?: true }>}
 */
export async function handleRoute({ method, path, params, body }) {
  if (method === 'GET' && path === '/api/health') {
    return { status: 200, data: { ok: true, broker: getBrokerStatus().connected, db: isDbEnabled() } };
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
  }

  if (method === 'POST' && path.startsWith('/api/cmd/')) {
    const name = path.slice('/api/cmd/'.length);
    const run = (Object.hasOwn(commands, name) ? commands[name] : null)
      ?? (name.startsWith('light/') ? b => sendLightCommand(name.slice('light/'.length), b) : null);
    if (!run) return { status: 404, data: { error: 'Không có lệnh này' } };
    if (!getBrokerStatus().connected) return { status: 503, data: { error: 'Backend chưa kết nối MQTT broker' } };
    const ok = run(body);
    return ok ? { status: 200, data: { ok } } : { status: 400, data: { error: 'Lệnh sai định dạng' } };
  }

  return { status: 404, data: { error: 'Not found' } };
}
