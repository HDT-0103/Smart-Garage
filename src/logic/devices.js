// Theo dõi kết nối của các ESP32 bằng nhịp tín hiệu (heartbeat).
// Thiết bị nào quá T.staleMs không gửi gì thì coi là mất kết nối.
import { state, notify } from '../store.js';
import { DEVICES, T } from '../config.js';
import { now, fmtTime } from '../utils/format.js';
import { addLog } from './log.js';

// Gọi mỗi khi nhận được bất kỳ dữ liệu nào từ thiết bị
export function deviceSeen(id, rssi) {
  const d = state.devices[id];
  if (!d) return;
  d.lastSeen = now();
  if (rssi != null) d.rssi = rssi;
}

// Gọi định kỳ để phát hiện thiết bị mất / có lại kết nối
export function checkDevices() {
  const t = now();
  DEVICES.forEach(({ id, name }) => {
    const d = state.devices[id];
    const online = t - d.lastSeen < T.staleMs;
    if (online === d.online) return;
    d.online = online;
    d.changedAt = t;
    if (online) addLog('device', 'good', 'wifi-high', `${name} đã kết nối lại`);
    else addLog('device', 'crit', 'wifi-slash', `${name} mất kết nối, lần cuối nhận dữ liệu lúc ${fmtTime(d.lastSeen)}`);
  });
  notify();
}

// Chế độ thật: ESP32 báo online/offline qua topic garage/device/<id>/status.
// "offline" do broker tự gửi (MQTT Last Will) khi ESP32 mất điện hoặc rớt mạng.
export function setDeviceStatus(id, online, { quiet = false, rssi = null } = {}) {
  const d = state.devices[id];
  const dev = DEVICES.find(x => x.id === id);
  if (!d || !dev) return;
  d.known = true;
  if (rssi != null) d.rssi = rssi;
  if (online) d.lastSeen = now();
  if (online !== d.online) {
    d.online = online;
    d.changedAt = now();
    if (!quiet) addLog('device', online ? 'good' : 'crit', online ? 'wifi-high' : 'wifi-slash',
      online ? `${dev.name} đã kết nối` : `${dev.name} mất kết nối (MQTT Last Will)`);
  }
  notify();
}
