/**
 * CÔNG CỤ TEST (không phải code chạy trên mạch): giả làm ESP32 gửi dữ liệu lên MQTT,
 * để thử luồng Broker -> Backend -> Web khi chưa cắm mạch thật.
 * Dùng đúng topic và payload như firmware/src/features/*.
 *
 * Chạy: cd backend && npm run fake-esp32
 * Gõ trong terminal:  g = rò rỉ gas · i = IR phát hiện lửa · b = nhấn nút báo cháy
 *                     c = xe vào/ra ô A1 · m = có người ở A1 · q = thoát
 */
import mqtt from 'mqtt';
import readline from 'node:readline';
import { MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD } from '../src/config/env.js';
import { TOPICS } from '../src/config/topics.js';
import { THRESHOLDS } from '../src/config/thresholds.js';

const DEVICE_ID = 'main';
const statusTopic = TOPICS.deviceStatus(DEVICE_ID);

const client = mqtt.connect(MQTT_URL, {
  username: MQTT_USERNAME || undefined,
  password: MQTT_PASSWORD || undefined,
  clientId: `fake-esp32-${DEVICE_ID}`,
  will: { topic: statusTopic, payload: 'offline', qos: 1, retain: true },
});

const pub = (topic, data, retain = false) =>
  client.publish(topic, typeof data === 'string' ? data : JSON.stringify(data), { qos: 1, retain });

const s = { temp: 29.5, hum: 65, gas: 850, air: 920, leakUntil: 0, fanOn: false, fanAuto: true,
  alarm: false, cause: '', siren: true, suppressed: false, carA1: false, lightA1: false, lightAuto: true, holdUntil: 0 };

const fanState = () => pub(TOPICS.fanState, { on: s.fanOn, mode: s.fanAuto ? 'auto' : 'manual' }, true);
const fireState = () => pub(TOPICS.fireState, { alarm: s.alarm, cause: s.alarm ? s.cause : '', siren: s.siren, button: s.cause === 'button' && s.alarm, suppressed: s.suppressed }, true);
const trigger = cause => { if (!s.alarm) { s.alarm = true; s.cause = cause; fireState(); } };
const lightState = () => pub(TOPICS.lightState('A1'), { on: s.lightA1, mode: s.lightAuto ? 'auto' : 'manual' }, true);
const slotState = () => pub(TOPICS.slot('A1'), { occupied: s.carA1, field: s.carA1 ? 135 : 48 }, true);

client.on('connect', () => {
  console.log(`[FAKE] Đã kết nối ${MQTT_URL} với tên ESP32 "${DEVICE_ID}"`);
  pub(statusTopic, 'online', true);
  client.subscribe('garage/cmd/#');
  fanState(); fireState(); lightState(); slotState();
});

// Nhận lệnh từ Web (qua Backend) giống firmware
client.on('message', (topic, buf) => {
  const cmd = JSON.parse(buf.toString());
  console.log(`[FAKE] Nhận lệnh ${topic} ${buf}`);
  if (topic === TOPICS.cmdFan) {
    if (cmd.mode) s.fanAuto = cmd.mode === 'auto';
    if (typeof cmd.on === 'boolean') { s.fanAuto = false; s.fanOn = cmd.on; }
    fanState();
  } else if (topic === TOPICS.cmdFire && cmd.alarm === false) {
    s.alarm = false;
    s.suppressed = s.gas >= THRESHOLDS.gasFire || s.temp >= THRESHOLDS.tempFire;
    fireState();
  } else if (topic === TOPICS.cmdSiren) {
    s.siren = cmd.enabled; fireState();
  } else if (topic === TOPICS.cmdLight('A1') || topic === TOPICS.cmdLightAll) {
    if (cmd.mode) s.lightAuto = cmd.mode === 'auto';
    if (typeof cmd.on === 'boolean') { s.lightAuto = false; s.lightA1 = cmd.on; }
    else if (s.lightAuto) s.lightA1 = Date.now() < s.holdUntil;
    lightState();
  }
});

// Mỗi 2 giây gửi số liệu môi trường; tự bật quạt / báo cháy như fan_feature.cpp, fire_feature.cpp
setInterval(() => {
  if (!client.connected) return;
  const leaking = Date.now() < s.leakUntil;
  s.temp += (Math.random() - 0.5) * 0.3 + (29.5 - s.temp) * 0.05;
  s.hum += (Math.random() - 0.5) * 1.2 + (65 - s.hum) * 0.05;
  // MQ-2 / MQ-135: giá trị ADC 0..4095 như firmware gửi
  s.gas += (Math.random() - 0.5) * 60 + (leaking ? 420 : 0);
  s.gas = s.fanOn ? s.gas - Math.max(0, s.gas - 850) * 0.16 : s.gas + (850 - s.gas) * 0.03;
  s.air += (Math.random() - 0.5) * 60 + (leaking ? 200 : 0);
  s.air = s.fanOn ? s.air - Math.max(0, s.air - 920) * 0.16 : s.air + (920 - s.air) * 0.03;
  const gas = Math.min(4095, Math.max(0, Math.round(s.gas)));
  const air = Math.min(4095, Math.max(0, Math.round(s.air)));
  pub(TOPICS.env, { temp: +s.temp.toFixed(1), hum: +s.hum.toFixed(1), gas, air });

  const over = gas >= THRESHOLDS.gasFire || s.temp >= THRESHOLDS.tempFire;
  if (s.suppressed && !over) { s.suppressed = false; fireState(); }
  if (!s.alarm && !s.suppressed && over) { s.alarm = true; s.cause = gas >= THRESHOLDS.gasFire ? 'gas' : 'temp'; fireState(); }
  if (s.fanAuto) {
    const want = s.fanOn
      ? (s.alarm || gas > THRESHOLDS.gasFanOff || air > THRESHOLDS.airFanOff)
      : (s.alarm || gas >= THRESHOLDS.gasFanOn || air >= THRESHOLDS.airFanOn);
    if (want !== s.fanOn) { s.fanOn = want; fanState(); }
  }
  if (s.lightAuto) {
    const want = Date.now() < s.holdUntil;
    if (want !== s.lightA1) { s.lightA1 = want; lightState(); }
  }
}, 2000);

// Đọc phím
readline.emitKeypressEvents(process.stdin);
if (process.stdin.isTTY) process.stdin.setRawMode(true);
process.stdin.on('keypress', (_, key) => {
  if (key.name === 'q' || (key.ctrl && key.name === 'c')) { pub(statusTopic, 'offline', true); setTimeout(() => process.exit(0), 200); }
  if (key.name === 'i') { trigger('ir'); console.log('[FAKE] IR phát hiện tín hiệu'); }
  if (key.name === 'b') { trigger('button'); console.log('[FAKE] Nhấn nút báo cháy'); }
  if (key.name === 'g') { s.leakUntil = Date.now() + 20000; console.log('[FAKE] Rò rỉ gas 20 giây'); }
  if (key.name === 'c') { s.carA1 = !s.carA1; slotState(); console.log(`[FAKE] Ô A1: ${s.carA1 ? 'có xe' : 'trống'}`); }
  if (key.name === 'm') {
    s.holdUntil = Date.now() + 8000;
    pub(TOPICS.motion('A1'), { distance: 60 });
    if (s.lightAuto && !s.lightA1) { s.lightA1 = true; lightState(); }
    console.log('[FAKE] Có người tại A1');
  }
});
console.log('[FAKE] Phím: g = rò rỉ gas · i = IR · b = nút báo cháy · c = xe vào/ra A1 · m = có người ở A1 · q = thoát');
