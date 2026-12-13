/**
 * TÍNH NĂNG 4: QUẠT HÚT KHÍ ĐỘC (FAN)
 * - Nhận trạng thái quạt từ ESP32: garage/fan/state -> { "on": true, "mode": "auto" }
 * - Gửi lệnh bật/tắt hoặc chuyển chế độ: garage/cmd/fan -> { "on": true } hoặc { "mode": "auto" }
 */
import { TOPICS } from '../../config/topics.js';
import { publishJson } from '../../core/mqttClient.js';
import { saveEvent } from '../../storage/history.js';

const fanState = {
  on: false,
  mode: 'auto',
  updatedAt: null,
};

export function handleFanStateMessage(data) {
  if (!data) return null;

  const before = `${fanState.on}/${fanState.mode}`;
  if (typeof data.on === 'boolean') fanState.on = data.on;
  if (data.mode === 'auto' || data.mode === 'manual') fanState.mode = data.mode;
  if (fanState.updatedAt !== null && before !== `${fanState.on}/${fanState.mode}`) {
    saveEvent('fan', 'state', null, { on: fanState.on, mode: fanState.mode });
  }
  fanState.updatedAt = Date.now();

  console.log(`[FAN] Quạt -> ${fanState.on ? 'BẬT' : 'TẮT'} (mode=${fanState.mode})`);
  return fanState;
}

export function sendFanOn(on, userId = null) {
  if (typeof on !== 'boolean') return false;
  const ok = publishJson(TOPICS.cmdFan, { on });
  if (ok) saveEvent('fan', 'command', null, { on }, userId);
  return ok;
}

export function sendFanMode(mode, userId = null) {
  if (mode !== 'auto' && mode !== 'manual') return false;
  const ok = publishJson(TOPICS.cmdFan, { mode });
  if (ok) saveEvent('fan', 'command', null, { mode }, userId);
  return ok;
}

export function getFanState() {
  return fanState;
}
