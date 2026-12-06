import { state, notify, latest, isEnvOnline } from '../store.js';
import { now } from '../utils/format.js';
import { sendCommand } from '../services/device.js';
import { addLog } from './log.js';

// Ghi nhận quạt bật/tắt để tính thời gian chạy và lượng gas đã hút
function markFan(on) {
  const F = state.fan;
  if (on) {
    F.startedAt = now();
    F.peakGas = latest('gas');
  } else if (F.startedAt) {
    F.todayMs += now() - F.startedAt;
    F.startedAt = null;
  }
  F.on = on;
}

export function setFan(on, reason) {
  if (state.fan.on === on) return;
  markFan(on);
  sendCommand({ fan: on });
  addLog('fan', on ? 'on' : '', 'fan', reason);
}

// Chế độ thật: ESP32 báo trạng thái quạt { on, mode } (topic garage/fan/state)
export function applyFanState({ on, mode }, { quiet = false } = {}) {
  const F = state.fan;
  if (mode === 'auto' || mode === 'manual') F.mode = mode;
  if (typeof on === 'boolean' && on !== F.on) {
    markFan(on);
    if (!quiet) addLog('fan', on ? 'on' : '', 'fan', on
      ? `Quạt đang chạy (${F.mode === 'auto' ? `ESP32 tự bật, MQ-2 ${latest('gas') ?? '--'} · MQ-135 ${latest('air') ?? '--'}` : 'chỉnh tay'})`
      : `Quạt đã tắt${F.mode === 'auto' ? ' (ESP32 tự tắt)' : ''}`);
  }
  notify();
}

export function setFanMode(mode) {
  if (state.fan.mode === mode || !isEnvOnline()) return;
  state.fan.mode = mode;
  sendCommand({ fanMode: mode });
  addLog('fan', '', 'fan', `Quạt chuyển sang ${mode === 'auto' ? 'tự động' : 'chỉnh tay'}`);
}

// Nút bật/tắt trên web: chuyển sang chỉnh tay rồi đảo trạng thái
export function toggleFanManual() {
  if (!isEnvOnline()) return; // không gửi được lệnh tới thiết bị mất kết nối
  state.fan.mode = 'manual';
  const on = !state.fan.on;
  setFan(on, `Quạt ${on ? 'bật' : 'tắt'} bằng tay`);
  notify();
}

// Theo dõi nồng độ cao nhất trong lượt chạy, để tính lượng gas đã hút
export function trackFanPeak(gas) {
  const F = state.fan;
  if (F.on) F.peakGas = Math.max(F.peakGas ?? gas, gas);
}
