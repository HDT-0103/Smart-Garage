// Cài đặt người dùng chỉnh được trên web, lưu trong localStorage của trình duyệt.
// Ngưỡng được ghi thẳng vào T (src/config.js) để mọi nơi đang đọc T tự dùng giá trị mới.
import { T } from './config.js';

// v2: ngưỡng gas đổi từ ppm sang giá trị ADC, bỏ cài đặt cũ đã lưu theo thang ppm
const KEY = 'garage-settings-v2';

// Các ngưỡng cho phép chỉnh
export const THRESHOLD_KEYS = ['gasFanOn', 'gasFanOff', 'gasFire', 'airFanOn', 'airFanOff', 'tempWarn', 'tempFire', 'humLow', 'humHigh', 'lightHoldMs'];

// Tuỳ chọn khác
export const prefs = {
  pin: '1234',     // mã PIN mặc định cho thao tác nhạy cảm (tắt báo cháy, tắt loa)
  notify: false,   // thông báo của trình duyệt
  sound: true,     // còi báo trên trình duyệt
};

export const DEFAULTS = {
  ...Object.fromEntries(THRESHOLD_KEYS.map(k => [k, T[k]])),
  ...prefs,
};

export function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch {}
  apply({ ...DEFAULTS, ...saved });
}

export function saveSettings(values) {
  apply({ ...currentSettings(), ...values });
  try { localStorage.setItem(KEY, JSON.stringify(currentSettings())); } catch {}
}

export function resetThresholds() {
  saveSettings(Object.fromEntries(THRESHOLD_KEYS.map(k => [k, DEFAULTS[k]])));
}

export function currentSettings() {
  return { ...Object.fromEntries(THRESHOLD_KEYS.map(k => [k, T[k]])), ...prefs };
}

function apply(values) {
  THRESHOLD_KEYS.forEach(k => { if (Number.isFinite(+values[k])) T[k] = +values[k]; });
  Object.keys(prefs).forEach(k => { if (k in values) prefs[k] = values[k]; });
}

/**
 * Kiểm tra ngưỡng trước khi lưu.
 * @returns {Record<string, string>} lỗi theo từng trường, rỗng nếu hợp lệ
 */
export function validateThresholds(v) {
  const err = {};
  const need = (k, min, max) => {
    if (!Number.isFinite(v[k])) err[k] = 'Nhập một số';
    else if (v[k] < min || v[k] > max) err[k] = `Trong khoảng ${min} - ${max}`;
  };
  // MQ-2 / MQ-135: giá trị ADC 12 bit 0..4095
  need('gasFanOff', 0, 4095); need('gasFanOn', 0, 4095); need('gasFire', 0, 4095);
  need('airFanOff', 0, 4095); need('airFanOn', 0, 4095);
  need('tempWarn', 20, 100); need('tempFire', 20, 100);
  need('humLow', 0, 100); need('humHigh', 0, 100);
  need('lightHoldMs', 2000, 600000);
  if (!err.gasFanOff && !err.gasFanOn && v.gasFanOff >= v.gasFanOn) err.gasFanOff = 'Phải nhỏ hơn ngưỡng bật quạt';
  if (!err.gasFanOn && !err.gasFire && v.gasFanOn >= v.gasFire) err.gasFanOn = 'Phải nhỏ hơn ngưỡng báo cháy';
  if (!err.airFanOff && !err.airFanOn && v.airFanOff >= v.airFanOn) err.airFanOff = 'Phải nhỏ hơn ngưỡng bật quạt';
  if (!err.tempWarn && !err.tempFire && v.tempWarn >= v.tempFire) err.tempWarn = 'Phải nhỏ hơn ngưỡng báo cháy';
  if (!err.humLow && !err.humHigh && v.humLow >= v.humHigh) err.humLow = 'Phải nhỏ hơn mức trên';
  return err;
}
