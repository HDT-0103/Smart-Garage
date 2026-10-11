import { state, notify } from '../store.js';
import { T } from '../config.js';
import { setFan, trackFanPeak } from './fan.js';
import { checkFire } from './fire.js';

// Nhận một lần đọc cảm biến môi trường: { t, temp, hum, gas }
export function ingestEnv(reading) {
  for (const key of ['temp', 'hum', 'gas']) {
    const series = state.env[key];
    series.push({ t: reading.t, v: reading[key] });
    if (series.length > T.historyLen) series.shift();
  }

  const F = state.fan;
  trackFanPeak(reading.gas);
  if (F.mode === 'auto') {
    if (!F.on && reading.gas >= T.gasFanOn) setFan(true, `Quạt tự bật, gas đạt ${reading.gas} ppm`);
    else if (F.on && reading.gas < T.gasFanOff && !state.fire.alarm) setFan(false, `Quạt tự tắt, gas đã về ${reading.gas} ppm`);
  }

  checkFire(reading.temp, reading.gas);
  notify();
}
