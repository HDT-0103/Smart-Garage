import { state, notify } from '../store.js';
import { T, LIVE } from '../config.js';
import { setFan, trackFanPeak } from './fan.js';
import { checkFire } from './fire.js';

// Nhận một lần đọc cảm biến môi trường: { t, temp, hum, gas }
export function ingestEnv(reading) {
  for (const key of ['temp', 'hum', 'gas']) {
    const series = state.env[key];
    series.push({ t: reading.t, v: reading[key] });
    if (series.length > T.historyLen) series.shift();
  }
  trackFanPeak(reading.gas);

  // Chế độ thật: ESP32 tự bật quạt và báo cháy (firmware fan_feature.cpp, fire_feature.cpp),
  // web chỉ hiển thị trạng thái ESP32 gửi lên. Chế độ mô phỏng: web tự quyết thay ESP32.
  if (!LIVE) {
    const F = state.fan;
    if (F.mode === 'auto') {
      if (!F.on && reading.gas >= T.gasFanOn) setFan(true, `Quạt tự bật, gas đạt ${reading.gas} ppm`);
      else if (F.on && reading.gas < T.gasFanOff && !state.fire.alarm) setFan(false, `Quạt tự tắt, gas đã về ${reading.gas} ppm`);
    }
    checkFire(reading.temp, reading.gas);
  }
  notify();
}

// Thay toàn bộ lịch sử bằng dữ liệu backend gửi (khi vừa kết nối hoặc kết nối lại)
export function loadEnvHistory(readings) {
  for (const key of ['temp', 'hum', 'gas']) {
    state.env[key] = readings.slice(-T.historyLen).map(r => ({ t: r.t, v: r[key] }));
  }
  notify();
}
