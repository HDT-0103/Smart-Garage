/**
 * Router MQTT: nhìn topic để biết message thuộc tính năng nào, rồi giao cho đúng file
 * trong src/features/. Kết quả trả về là sự kiện để đẩy lên Web (qua api/events.js).
 *
 *   garage/env                 -> features/environment
 *   garage/slot/<id>           -> features/parking
 *   garage/motion/<id>         -> features/lighting
 *   garage/light/<id>/state    -> features/lighting
 *   garage/fan/state           -> features/fan
 *   garage/fire/state          -> features/fire
 *   garage/device/<id>/status  -> features/devices
 *   garage/cmd/...             -> bỏ qua (lệnh do chính backend gửi xuống ESP32)
 */
import { safeParseJson } from './mqttClient.js';
import { handleSlotMessage } from '../features/parking/parking.backend.js';
import { handleMotionMessage, handleLightStateMessage } from '../features/lighting/lighting.backend.js';
import { handleEnvMessage } from '../features/environment/environment.backend.js';
import { handleFireStateMessage } from '../features/fire/fire.backend.js';
import { handleFanStateMessage } from '../features/fan/fan.backend.js';
import { handleDeviceStatusMessage } from '../features/devices/devices.backend.js';

/**
 * @param {string} topic
 * @param {string} raw  payload dạng chuỗi
 * @returns {{ event: string, data: object } | null}  null nếu không cần báo lên Web
 */
export function routeMqttMessage(topic, raw) {
  const [, type, id, sub] = topic.split('/');
  const json = safeParseJson(raw);
  const result = (event, data) => (data ? { event, data } : null);

  if (type === 'env') return result('env', handleEnvMessage(json)?.reading);
  if (type === 'slot' && id) return result('slot', handleSlotMessage(id, json));
  if (type === 'motion' && id) return result('motion', handleMotionMessage(id, json));
  if (type === 'light' && id && sub === 'state') return result('light', handleLightStateMessage(id, json));
  if (type === 'fan' && id === 'state') return result('fan', handleFanStateMessage(json));
  if (type === 'fire' && id === 'state') return result('fire', handleFireStateMessage(json));
  if (type === 'device' && id && sub === 'status') return result('device', handleDeviceStatusMessage(id, raw));
  return null;
}
