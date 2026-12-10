import { state, notify, isSlotOnline } from '../store.js';
import { LIGHT_IDS, T } from '../config.js';
import { now } from '../utils/format.js';
import { sendCommand } from '../services/device.js';
import { addLog } from './log.js';

// Gọi mỗi khi cảm biến siêu âm của một ô gửi số đo
export function onMotion(id, distanceCm) {
  const L = state.lights[id];
  if (!L) return;
  L.distance = distanceCm;
  if (distanceCm >= 2 && distanceCm <= T.lightDistCm) {
    L.lastSeen = now();
    L.holdUntil = now() + T.lightHoldMs;
  }
}

// Cập nhật đèn đang ở chế độ tự động (gọi định kỳ).
// Đèn thuộc thiết bị mất kết nối thì giữ nguyên trạng thái cuối cùng đã biết.
export function tickAutoLights() {
  const t = now();
  LIGHT_IDS.forEach(id => {
    const L = state.lights[id];
    if (L.mode === 'auto' && isSlotOnline(id)) L.on = t < L.holdUntil;
  });
  notify();
}

export const hasRecentMotion = (L, t = now()) => !!L.lastSeen && t - L.lastSeen < 1500;

export function setLight(id, on) {
  if (!isSlotOnline(id)) return; // không gửi được lệnh tới thiết bị mất kết nối
  const L = state.lights[id];
  L.mode = 'manual';
  L.on = on;
  sendCommand({ light: id, on });
  addLog('light', 'on', 'lightbulb', `Đèn ${id} ${on ? 'bật' : 'tắt'} bằng tay`);
}

export function setLightMode(id, mode) {
  const L = state.lights[id];
  if (L.mode === mode || !isSlotOnline(id)) return;
  L.mode = mode;
  if (mode === 'auto') L.on = now() < L.holdUntil;
  sendCommand({ light: id, mode });
  addLog('light', '', 'lightbulb', `Đèn ${id} chuyển sang ${mode === 'auto' ? 'tự động' : 'chỉnh tay'}`);
}

// mode 'auto' trả mọi đèn về tự động; 'manual' kèm on = true/false để bật/tắt hết
export function setAllLights(mode, on = false) {
  const t = now();
  LIGHT_IDS.filter(isSlotOnline).forEach(id => {
    const L = state.lights[id];
    L.mode = mode;
    L.on = mode === 'manual' ? on : t < L.holdUntil;
  });
  sendCommand({ light: 'all', mode, on });
  addLog('light', 'on', 'lightbulb', mode === 'auto' ? 'Toàn bộ đèn chuyển sang tự động' : `Đã ${on ? 'bật' : 'tắt'} toàn bộ đèn bằng tay`);
}

// Chế độ thật: ESP32 báo trạng thái đèn { on, mode } (topic garage/light/<id>/state)
export function applyLightState(id, { on, mode }) {
  const L = state.lights[id];
  if (!L) return;
  if (typeof on === 'boolean') L.on = on;
  if (mode === 'auto' || mode === 'manual') L.mode = mode;
  notify();
}
