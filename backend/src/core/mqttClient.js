/**
 * Core MQTT client: kết nối broker, nhận message, publish lệnh JSON xuống ESP32.
 * File này không biết gì về từng tính năng; việc phân loại topic nằm ở core/mqttRouter.js.
 */
import mqtt from 'mqtt';
import { TOPICS } from '../config/topics.js';

let client = null;
let brokerUrl = '';

/**
 * Kết nối tới MQTT Broker.
 * @param {object} o
 * @param {string} o.url
 * @param {string} [o.username]
 * @param {string} [o.password]
 * @param {(topic: string, raw: string) => void} o.onMessage   mỗi message nhận được
 * @param {(connected: boolean) => void} [o.onStatus]          khi kết nối / mất kết nối broker
 */
export function connectMqtt({ url, username, password, onMessage, onStatus }) {
  brokerUrl = url;
  let wasConnected = false;
  const setStatus = connected => {
    if (connected === wasConnected) return; // chỉ báo khi trạng thái thật sự đổi
    wasConnected = connected;
    onStatus?.(connected);
  };

  client = mqtt.connect(url, {
    username: username || undefined,
    password: password || undefined,
    reconnectPeriod: 3000,
  });

  client.on('connect', () => {
    console.log(`[MQTT] Đã kết nối broker: ${url}`);
    setStatus(true);
    client.subscribe(TOPICS.subscribeAll, err => {
      if (err) console.error('[MQTT] Lỗi subscribe:', err.message);
      else console.log(`[MQTT] Đang lắng nghe ${TOPICS.subscribeAll}`);
    });
  });

  client.on('close', () => setStatus(false));
  client.on('reconnect', () => console.log('[MQTT] Đang kết nối lại...'));
  client.on('error', err => console.error('[MQTT] Lỗi:', err.message));

  client.on('message', (topic, buffer) => {
    onMessage(topic, buffer.toString());
  });

  return client;
}

export function getBrokerStatus() {
  return { url: brokerUrl, connected: Boolean(client?.connected) };
}

/**
 * Gửi dữ liệu JSON xuống thiết bị qua MQTT.
 * @returns {boolean} false nếu chưa kết nối broker
 */
export function publishJson(topic, payload, retain = false) {
  if (!client?.connected) {
    console.warn(`[MQTT] Chưa kết nối broker, bỏ qua publish tới ${topic}`);
    return false;
  }
  client.publish(topic, JSON.stringify(payload), { qos: 1, retain });
  console.log(`[MQTT] -> ${topic} ${JSON.stringify(payload)}`);
  return true;
}

/**
 * Parse payload JSON an toàn (trả về null nếu payload chỉ là chuỗi thường như "online").
 */
export function safeParseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
