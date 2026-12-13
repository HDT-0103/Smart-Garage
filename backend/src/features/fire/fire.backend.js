/**
 * TÍNH NĂNG 3b: BÁO CHÁY VÀ LOA (FIRE)
 * - Nhận trạng thái báo cháy từ ESP32: garage/fire/state
 *   Payload mẫu: { "alarm": true, "cause": "gas", "siren": true, "suppressed": false }
 *   cause: "gas" | "temp" | "ir"; suppressed: đã tắt từ web nhưng chỉ số vẫn cao (tạm không báo lại)
 * - Gửi lệnh tắt báo cháy / tắt mở loa: garage/cmd/fire, garage/cmd/siren
 */
import { TOPICS } from '../../config/topics.js';
import { publishJson } from '../../core/mqttClient.js';
import { saveEvent } from '../../storage/history.js';

const fireState = {
  alarm: false,
  cause: null,
  sirenEnabled: true,
  suppressed: false,
  updatedAt: null,
};

/**
 * Cập nhật trạng thái báo cháy khi ESP32 gửi lên.
 */
export function handleFireStateMessage(data) {
  if (!data) return null;

  // Lưu lúc bắt đầu / kết thúc báo cháy (bỏ qua tin retained lần đầu sau khi khởi động)
  if (fireState.updatedAt !== null && typeof data.alarm === 'boolean' && data.alarm !== fireState.alarm) {
    saveEvent('fire', data.alarm ? 'alarm_on' : 'alarm_off', null, { cause: data.cause || null });
  }

  if (typeof data.alarm === 'boolean') fireState.alarm = data.alarm;
  if ('cause' in data) fireState.cause = data.cause || null;
  if (typeof data.siren === 'boolean') fireState.sirenEnabled = data.siren;
  if (typeof data.suppressed === 'boolean') fireState.suppressed = data.suppressed;
  fireState.updatedAt = Date.now();

  if (fireState.alarm) {
    console.error(`[FIRE] BÁO CHÁY ĐANG BẬT! Nguyên nhân: ${fireState.cause ?? 'không rõ'}`);
  } else {
    console.log('[FIRE] Trạng thái báo cháy: An toàn');
  }
  return fireState;
}

/**
 * Gửi lệnh tắt báo cháy từ Web/Backend xuống ESP32.
 */
export function sendTurnOffAlarm(userId = null) {
  const ok = publishJson(TOPICS.cmdFire, { alarm: false });
  if (ok) saveEvent('fire', 'command', null, { alarm: false }, userId);
  return ok;
}

/**
 * Gửi lệnh bật/tắt còi báo động (buzzer) xuống ESP32.
 */
export function sendSetSiren(enabled, userId = null) {
  if (typeof enabled !== 'boolean') return false;
  const ok = publishJson(TOPICS.cmdSiren, { enabled });
  if (ok) saveEvent('fire', 'command', null, { siren: enabled }, userId);
  return ok;
}

export function getFireState() {
  return fireState;
}
