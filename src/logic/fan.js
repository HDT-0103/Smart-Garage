import { state, notify, latest, isEnvOnline } from '../store.js';
import { now } from '../utils/format.js';
import { sendCommand } from '../services/device.js';
import { addLog } from './log.js';

export function setFan(on, reason) {
  const F = state.fan;
  if (F.on === on) return;
  if (on) {
    F.startedAt = now();
    F.peakGas = latest('gas');
  } else if (F.startedAt) {
    F.todayMs += now() - F.startedAt;
    F.startedAt = null;
  }
  F.on = on;
  sendCommand({ fan: on });
  addLog('fan', on ? 'on' : '', 'fan', reason);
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
