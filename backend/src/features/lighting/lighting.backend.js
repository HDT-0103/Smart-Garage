/**
 * TÍNH NĂNG 2: ĐÈN TỰ ĐỘNG SIÊU ÂM & BẬT/TẮT TAY (LIGHTING)
 * - Nhận dữ liệu khoảng cách từ HC-SR04: garage/motion/<id> -> { "distance": 85 }
 * - Nhận trạng thái đèn từ ESP32:      garage/light/<id>/state -> { "on": true, "mode": "auto" }
 * - Gửi lệnh bật/tắt hoặc chuyển mode:  garage/cmd/light/<id> hoặc garage/cmd/light/all
 */
import { LIGHT_IDS } from '../../config/layout.js';
import { THRESHOLDS } from '../../config/thresholds.js';
import { TOPICS } from '../../config/topics.js';
import { publishJson } from '../../core/mqttClient.js';
import { saveEvent } from '../../storage/history.js';

const lights = Object.fromEntries(
  LIGHT_IDS.map(id => [id, { id, on: false, mode: 'auto', distance: null, updatedAt: null }])
);

/**
 * Nhận khoảng cách đo được từ cảm biến siêu âm HC-SR04.
 */
export function handleMotionMessage(slotId, data) {
  const light = lights[slotId];
  if (!light || typeof data?.distance !== 'number') return null;

  light.distance = data.distance;
  light.updatedAt = Date.now();
  const hasMotion = data.distance >= 2 && data.distance <= THRESHOLDS.lightDistCm;
  if (hasMotion) {
    console.log(`[LIGHT] Phát hiện chuyển động tại ${slotId}: ${data.distance} cm`);
  }
  return { slotId, distance: data.distance, hasMotion };
}

/**
 * Nhận trạng thái đèn thực tế do ESP32 báo lên.
 */
export function handleLightStateMessage(slotId, data) {
  const light = lights[slotId];
  if (!light || !data) return null;

  const before = `${light.on}/${light.mode}`;
  if (typeof data.on === 'boolean') light.on = data.on;
  if (data.mode === 'auto' || data.mode === 'manual') light.mode = data.mode;
  if (light.updatedAt !== null && before !== `${light.on}/${light.mode}`) {
    saveEvent('lighting', 'state', slotId, { on: light.on, mode: light.mode });
  }
  light.updatedAt = Date.now();

  console.log(`[LIGHT] Đèn ${slotId} -> on=${light.on}, mode=${light.mode}`);
  return light;
}

/**
 * Gửi lệnh điều khiển một đèn (bật/tắt tay hoặc trả về auto).
 * @param {string} slotId
 * @param {{ on?: boolean, mode?: 'auto' | 'manual' }} cmd
 */
export function sendLightCommand(slotId, cmd, userId = null) {
  if (!lights[slotId]) return false;
  const payload = {};
  if (cmd?.mode === 'auto' || cmd?.mode === 'manual') payload.mode = cmd.mode;
  if (typeof cmd?.on === 'boolean') payload.on = cmd.on;
  if (Object.keys(payload).length === 0) return false;
  const ok = publishJson(TOPICS.cmdLight(slotId), payload);
  if (ok) saveEvent('lighting', 'command', slotId, payload, userId);
  return ok;
}

/**
 * Gửi lệnh điều khiển toàn bộ đèn.
 * @param {'auto' | 'manual'} mode
 * @param {boolean} on
 */
export function sendAllLightsCommand(mode, on = false, userId = null) {
  if (mode !== 'auto' && mode !== 'manual') return false;
  const payload = mode === 'auto' ? { mode: 'auto' } : { mode: 'manual', on: Boolean(on) };
  const ok = publishJson(TOPICS.cmdLightAll, payload);
  if (ok) saveEvent('lighting', 'command', 'all', payload, userId);
  return ok;
}

export function getLightingState() {
  return lights;
}
