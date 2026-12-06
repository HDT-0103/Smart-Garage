import { state, notify } from '../store.js';
import { T, LIVE } from '../config.js';
import { setFan, trackFanPeak } from './fan.js';
import { checkFire } from './fire.js';

const KEYS = ['temp', 'hum', 'gas', 'air'];

// Nhận một lần đọc cảm biến môi trường: { t, temp, hum, gas, air } (gas, air: ADC 0..4095)
export function ingestEnv(reading) {
  for (const key of KEYS) {
    if (typeof reading[key] !== 'number') continue; // mạch không gắn MQ-135 thì bỏ qua
    const series = state.env[key];
    series.push({ t: reading.t, v: reading[key] });
    if (series.length > T.historyLen) series.shift();
  }
  trackFanPeak(reading.gas);

  // Chế độ thật: ESP32 tự bật quạt và báo cháy (firmware fan_feature.cpp, fire_feature.cpp),
  // web chỉ hiển thị trạng thái ESP32 gửi lên. Chế độ mô phỏng: web tự quyết thay ESP32.
  if (!LIVE) {
    const F = state.fan, gas = reading.gas, air = reading.air ?? 0;
    if (F.mode === 'auto') {
      if (!F.on && (gas >= T.gasFanOn || air >= T.airFanOn)) {
        setFan(true, `Quạt tự bật, ${gas >= T.gasFanOn ? `MQ-2 đạt ${gas}` : `MQ-135 đạt ${air}`}`);
      } else if (F.on && gas <= T.gasFanOff && air <= T.airFanOff && !state.fire.alarm) {
        setFan(false, `Quạt tự tắt, MQ-2 ${gas} · MQ-135 ${air}`);
      }
    }
    checkFire(reading.temp, reading.gas);
  }
  notify();
}

// Thay toàn bộ lịch sử bằng dữ liệu backend gửi (khi vừa kết nối hoặc kết nối lại)
export function loadEnvHistory(readings) {
  for (const key of KEYS) {
    state.env[key] = readings.filter(r => typeof r[key] === 'number').slice(-T.historyLen).map(r => ({ t: r.t, v: r[key] }));
  }
  notify();
}
