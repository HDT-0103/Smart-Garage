// Cầu nối với phần cứng (ESP32).
//
// Gửi lệnh: mọi thao tác điều khiển trên web đều đi qua sendCommand().
// Nhận dữ liệu: khi nối thiết bị thật, gọi các hàm sau từ callback MQTT / Firebase
// thay cho src/services/simulator.js:
//   - ingestEnv({ t, temp, hum, gas })           src/logic/environment.js
//   - onMotion(slotId, distanceCm)               src/logic/lights.js
//   - setOccupied(slotId, true | false, field)   src/logic/parking.js
//   - pressFireButton()                          src/logic/fire.js

export function sendCommand(cmd) {
  // TODO: ví dụ với MQTT
  // client.publish('garage/cmd', JSON.stringify(cmd));
  console.debug('[cmd]', cmd);
}
