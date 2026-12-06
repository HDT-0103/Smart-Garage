/**
 * Toàn bộ MQTT topic của hệ thống
 * (giữ đồng bộ với firmware/include/topics.h).
 */
export const TOPICS = {
  subscribeAll: 'garage/#',

  // ESP32 -> Backend
  env: 'garage/env',                                  // { temp, hum, gas }
  slot: id => `garage/slot/${id}`,                    // { occupied, field }
  motion: id => `garage/motion/${id}`,                // { distance }
  lightState: id => `garage/light/${id}/state`,       // { on, mode }
  fanState: 'garage/fan/state',                       // { on, mode }
  fireState: 'garage/fire/state',                     // { alarm, cause, siren, button, suppressed }
  deviceStatus: id => `garage/device/${id}/status`,   // "online" | "offline" (Last Will)

  // Backend -> ESP32
  cmdLight: id => `garage/cmd/light/${id}`,           // { on } | { mode }
  cmdLightAll: 'garage/cmd/light/all',                // { mode: 'auto' } | { mode: 'manual', on }
  cmdFan: 'garage/cmd/fan',                           // { on } | { mode }
  cmdFire: 'garage/cmd/fire',                         // { alarm: false }
  cmdSiren: 'garage/cmd/siren',                       // { enabled }
};
