// Cài đặt người dùng chỉnh được trên web, lưu trong localStorage của trình duyệt.
// Ngưỡng được ghi thẳng vào T (src/config.js) để mọi nơi đang đọc T tự dùng giá trị mới.
import { T } from './config.js';

const KEY = 'garage-settings';

// Các ngưỡng cho phép chỉnh
export const THRESHOLD_KEYS = ['gasFanOn', 'gasFanOff', 'gasFire', 'tempWarn', 'tempFire', 'humLow', 'humHigh', 'lightHoldMs'];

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
  need('gasFanOff', 50, 5000); need('gasFanOn', 50, 5000); need('gasFire', 50, 5000);
  need('tempWarn', 20, 100); need('tempFire', 20, 100);
  need('humLow', 0, 100); need('humHigh', 0, 100);
  need('lightHoldMs', 2000, 600000);
  if (!err.gasFanOff && !err.gasFanOn && v.gasFanOff >= v.gasFanOn) err.gasFanOff = 'Phải nhỏ hơn ngưỡng bật quạt';
  if (!err.gasFanOn && !err.gasFire && v.gasFanOn >= v.gasFire) err.gasFanOn = 'Phải nhỏ hơn ngưỡng báo cháy';
  if (!err.tempWarn && !err.tempFire && v.tempWarn >= v.tempFire) err.tempWarn = 'Phải nhỏ hơn ngưỡng báo cháy';
  if (!err.humLow && !err.humHigh && v.humLow >= v.humHigh) err.humLow = 'Phải nhỏ hơn mức trên';
  return err;
}
