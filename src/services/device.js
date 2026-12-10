// Cầu nối gửi lệnh xuống phần cứng (ESP32). Mọi thao tác điều khiển trên web đi qua sendCommand().
//
//   Chế độ mô phỏng: chỉ in ra console.
//   Chế độ thật:     gọi API của backend, backend publish MQTT xuống ESP32 (xem services/backend.js).
//
// Nhận dữ liệu từ ESP32 nằm ở services/backend.js (thật) hoặc services/simulator.js (mô phỏng).
import { LIVE } from '../config.js';
import { postCommand } from './backend.js';

/**
 * Lệnh từ src/logic/ -> API backend -> MQTT topic
 *   { fan: true|false }              POST /api/cmd/fan {on}         garage/cmd/fan
 *   { fanMode: 'auto'|'manual' }     POST /api/cmd/fan {mode}       garage/cmd/fan
 *   { alarm: false }                 POST /api/cmd/fire/off         garage/cmd/fire
 *   { siren: true|false }            POST /api/cmd/siren {enabled}  garage/cmd/siren
 *   { light: 'A1', on | mode }       POST /api/cmd/light/A1         garage/cmd/light/A1
 *   { light: 'all', mode, on }       POST /api/cmd/light/all        garage/cmd/light/all
 */
export function sendCommand(cmd) {
  if (!LIVE) {
    console.debug('[cmd mô phỏng]', cmd);
    return;
  }
  if ('fan' in cmd) return postCommand('/api/cmd/fan', { on: cmd.fan });
  if ('fanMode' in cmd) return postCommand('/api/cmd/fan', { mode: cmd.fanMode });
  if (cmd.alarm === false) return postCommand('/api/cmd/fire/off');
  if ('siren' in cmd && !('alarm' in cmd)) return postCommand('/api/cmd/siren', { enabled: cmd.siren });
  if ('light' in cmd) {
    const body = {};
    if ('mode' in cmd) body.mode = cmd.mode;
    if ('on' in cmd) body.on = cmd.on;
    return postCommand(`/api/cmd/light/${cmd.light}`, body);
  }
  if ('config' in cmd) return postCommand('/api/cmd/config', cmd.config);
  // { alarm: true } chỉ có ở mô phỏng: chế độ thật do ESP32 tự báo cháy
}
