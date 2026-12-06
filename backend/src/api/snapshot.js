/**
 * Ảnh chụp toàn bộ trạng thái hiện tại, gom từ từng tính năng.
 * Dùng cho GET /api/status và lần đầu Web mở kết nối /api/events.
 */
import { getBrokerStatus } from '../core/mqttClient.js';
import { getDevicesState } from '../features/devices/devices.backend.js';
import { getEnvironmentState } from '../features/environment/environment.backend.js';
import { getFireState } from '../features/fire/fire.backend.js';
import { getFanState } from '../features/fan/fan.backend.js';
import { getParkingState } from '../features/parking/parking.backend.js';
import { getLightingState } from '../features/lighting/lighting.backend.js';

export function getSnapshot() {
  return {
    broker: getBrokerStatus(),
    devices: getDevicesState(),
    env: getEnvironmentState().history,
    fire: getFireState(),
    fan: getFanState(),
    slots: getParkingState(),
    lights: getLightingState(),
  };
}
