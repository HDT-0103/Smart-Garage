/**
 * Điểm khởi chạy Backend Smart Garage. Chỉ nối các phần lại với nhau:
 *
 *   ESP32 --MQTT--> core/mqttClient --> core/mqttRouter --> features/<tính năng> --> storage (Postgres)
 *                                                              |
 *   Web  <--SSE---- api/events  <---------- sự kiện -----------+
 *   Web  --POST---> api/routes  --> features/<tính năng>.send...() --MQTT--> ESP32
 */
import { MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD, HTTP_PORT } from './config/env.js';
import { connectMqtt } from './core/mqttClient.js';
import { routeMqttMessage } from './core/mqttRouter.js';
import { broadcast } from './api/events.js';
import { startHttpServer } from './api/httpServer.js';
import { initDb } from './storage/db.js';
import { getEnvHistory, deleteOldData } from './storage/history.js';
import { restoreEnvHistory } from './features/environment/environment.backend.js';
import { startReportScheduler } from './features/notify/notify.backend.js';

// 1. Database: nối trước để lịch sử biểu đồ có sẵn khi web mở
if (await initDb()) {
  restoreEnvHistory(await getEnvHistory(10));
  deleteOldData();
  setInterval(deleteOldData, 24 * 60 * 60 * 1000); // mỗi ngày dọn dữ liệu cũ một lần
}

// 2. MQTT: nhận dữ liệu ESP32, giao cho từng tính năng, đẩy lên web
connectMqtt({
  url: MQTT_URL,
  username: MQTT_USERNAME,
  password: MQTT_PASSWORD,
  onMessage(topic, raw) {
    const ev = routeMqttMessage(topic, raw);
    if (ev) broadcast(ev.event, ev.data);
  },
  onStatus(connected) {
    broadcast('broker', { url: MQTT_URL, connected });
  },
});

// 3. HTTP: API cho web
startHttpServer(HTTP_PORT);

// 4. Báo cáo hằng ngày qua email
startReportScheduler();
