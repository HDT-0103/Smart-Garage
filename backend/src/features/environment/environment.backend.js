/**
 * TÍNH NĂNG 3a: THEO DÕI MÔI TRƯỜNG - NHIỆT ĐỘ, ĐỘ ẨM, KHÍ GAS, CHẤT LƯỢNG KHÔNG KHÍ (ENVIRONMENT)
 * - Nhận dữ liệu từ DHT11 + MQ-2 + MQ-135 + IR qua topic: garage/env
 * - Payload mẫu: { "temp": 30.4, "hum": 66, "gas": 850, "air": 920, "ir": 0 }  (ir: 4095 - ADC thô)
 */
import { THRESHOLDS } from '../../config/thresholds.js';
import { saveEnvReading } from '../../storage/history.js';
import { updateDeviceRssi } from '../devices/devices.backend.js';

const envHistory = [];
const MAX_HISTORY = 120;

/**
 * Lưu số liệu môi trường (bộ nhớ + database) và đánh giá mức độ an toàn.
 */
export function handleEnvMessage(data) {
  const ir = Number.isInteger(data?.ir) && data.ir >= 0 && data.ir <= 4095 ? data.ir : null;
  const hasDht = Number.isFinite(data?.temp) && Number.isFinite(data?.hum);
  if (!Number.isFinite(data?.gas) || (!hasDht && ir === null)) {
    return null;
  }

  const reading = {
    t: Date.now(),
    temp: hasDht ? data.temp : null,
    hum: hasDht ? data.hum : null,
    ir,
    gas: data.gas,
    air: typeof data.air === 'number' ? data.air : null, // MQ-135, có thể thiếu nếu mạch không gắn
    rssi: typeof data.rssi === 'number' ? data.rssi : null,
  };

  if (reading.rssi !== null) updateDeviceRssi('main', reading.rssi);

  envHistory.push(reading);
  if (envHistory.length > MAX_HISTORY) envHistory.shift();
  saveEnvReading(reading); // bảng env_readings, tối đa 1 bản ghi mỗi ENV_SAVE_INTERVAL_MS

  const warnings = [];
  if (reading.gas >= THRESHOLDS.gasFire) warnings.push(`GAS NGUY HIỂM (MQ-2 ${reading.gas})`);
  else if (reading.gas >= THRESHOLDS.gasFanOn) warnings.push(`Gas cao (MQ-2 ${reading.gas})`);
  if (reading.air !== null && reading.air >= THRESHOLDS.airFanOn) warnings.push(`Không khí kém (MQ-135 ${reading.air})`);

  if (reading.temp >= THRESHOLDS.tempFire) warnings.push(`NHIỆT ĐỘ CHÁY (${reading.temp}°C)`);
  else if (reading.temp >= THRESHOLDS.tempWarn) warnings.push(`Nhiệt độ cao (${reading.temp}°C)`);

  if (warnings.length > 0) {
    console.warn(`[ENV] Cảnh báo: ${warnings.join(' | ')}`);
  }

  return { reading, warnings };
}

/** Nạp lại lịch sử từ database khi backend vừa khởi động, để biểu đồ trên web không bị trống. */
export function restoreEnvHistory(readings) {
  envHistory.splice(0, envHistory.length, ...readings.slice(-MAX_HISTORY));
}

export function getEnvironmentState() {
  return {
    latest: envHistory[envHistory.length - 1] ?? null,
    historyCount: envHistory.length,
    history: envHistory,
  };
}
