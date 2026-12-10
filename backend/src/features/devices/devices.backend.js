/**
 * TÍNH NĂNG 5: GIÁM SÁT KẾT NỐI ESP32 (DEVICES / HEARTBEAT & LAST WILL)
 * - Nhận trạng thái từ topic retained: garage/device/<id>/status -> "online" | "offline"
 */
import { DEVICE_IDS } from '../../config/layout.js';
import { saveEvent } from '../../storage/history.js';

const devices = Object.fromEntries(
  DEVICE_IDS.map(id => [id, { id, online: false, rssi: null, updatedAt: null }])
);

export function updateDeviceRssi(deviceId, rssi) {
  const dev = devices[deviceId];
  if (!dev || typeof rssi !== 'number') return;
  dev.rssi = rssi;
}

export function handleDeviceStatusMessage(deviceId, rawStatus) {
  const dev = devices[deviceId];
  if (!dev) return null;

  const online = rawStatus.trim().toLowerCase() === 'online';
  if (dev.updatedAt !== null && online !== dev.online) {
    saveEvent('devices', online ? 'online' : 'offline', deviceId);
  }
  dev.online = online;
  dev.updatedAt = Date.now();

  console.log(`[DEVICE] ${deviceId} -> ${dev.online ? 'ONLINE' : 'OFFLINE'}`);
  return dev;
}

export function getDevicesState() {
  return devices;
}
