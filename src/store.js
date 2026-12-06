// Trạng thái toàn hệ thống + cơ chế thông báo cho giao diện vẽ lại.
// Logic (src/logic) thay đổi state rồi gọi notify(); components chỉ đọc state.
import { SLOT_IDS, DEVICES, T, LIVE, BACKEND_URL } from './config.js';
import { now, rnd } from './utils/format.js';

// Mô phỏng bắt đầu với vài ô có xe; chế độ thật bắt đầu trống, chờ ESP32 báo lên
const occupiedAtStart = new Set(LIVE ? [] : ['A1', 'A2', 'A4', 'B1', 'B3', 'B5', 'C1', 'C2', 'C5', 'D2', 'D3', 'D4']);

export const state = {
  slots: {},   // { A1: { id, row, col, occupied, pending, since, field } }
  lights: {},  // { A1: { id, on, mode: 'auto' | 'manual', holdUntil, lastSeen, distance } }
  movers: [],  // xe / người đang đi trên lối đi (chỉ dùng cho mô phỏng)
  env: { temp: [], hum: [], gas: [], air: [] }, // mỗi phần tử { t, v }; gas = MQ-2, air = MQ-135 (ADC)
  fan: { on: false, mode: 'auto', startedAt: null, peakGas: null, todayMs: LIVE ? 0 : 23 * 60e3 },
  fire: { alarm: false, cause: null, since: null, sirenEnabled: true, buttonPressed: false, suppressed: false },
  log: [],     // { t, cat, kind, icon, msg }
  // known: đã từng nhận tin từ ESP32 này chưa (chế độ thật chỉ hiện những ESP32 đã kết nối)
  devices: Object.fromEntries(DEVICES.map(d => [d.id, LIVE
    ? { online: false, known: false, lastSeen: null, changedAt: now(), rssi: null }
    : { online: true, known: true, lastSeen: now(), changedAt: now(), rssi: -60 }])),
  // Kết nối Web -> Backend -> MQTT broker (chỉ dùng ở chế độ thật)
  link: { live: LIVE, url: BACKEND_URL, connected: false, broker: false },
};

// Trạng thái riêng của giao diện (không gửi xuống thiết bị)
export const ui = { selectedSlot: 'A1', selectedLight: 'A1', logFilter: 'all' };

SLOT_IDS.forEach(id => {
  const occupied = occupiedAtStart.has(id);
  state.slots[id] = {
    id, row: id[0], col: +id.slice(1), occupied, pending: false,
    since: LIVE ? now() : now() - rnd(3, 180) * 60e3, field: occupied ? T.fieldCar : T.fieldEmpty,
  };
  state.lights[id] = { id, on: false, mode: 'auto', holdUntil: 0, lastSeen: null, distance: 300 };
});

/* ---------- Đăng ký nhận thay đổi ---------- */
const subscribers = new Set();
let queued = false;

export function subscribe(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

// Gom nhiều thay đổi trong cùng một khung hình thành một lần vẽ
export function notify() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    subscribers.forEach(fn => fn(state));
  });
}

/* ---------- Selectors ---------- */
export const latest = key => state.env[key][state.env[key].length - 1]?.v;
export const isFree = id => !state.slots[id].occupied && !state.slots[id].pending;
export const freeCount = () => SLOT_IDS.filter(isFree).length;
export const occupiedCount = () => SLOT_IDS.filter(id => state.slots[id].occupied).length;
export const lightsOnCount = () => SLOT_IDS.filter(id => state.lights[id].on).length;
export const manualLightCount = () => SLOT_IDS.filter(id => state.lights[id].mode === 'manual').length;

// Thiết bị
// Chế độ thật: nếu ESP32 của khu chưa từng kết nối (chỉ dùng 1 ESP32 cho cả mô hình)
// thì coi các ô khu đó do ESP32 trung tâm phụ trách
export function deviceOfRow(row) {
  const id = DEVICES.find(d => d.rows?.includes(row))?.id;
  return state.devices[id].known ? id : 'main';
}
export const isSlotOnline = id => state.devices[deviceOfRow(id[0])].online;
export const isEnvOnline = () => state.devices.main.online;
export const knownDevices = () => DEVICES.filter(d => state.devices[d.id].known);
export const offlineDevices = () => knownDevices().filter(d => !state.devices[d.id].online);
export const envUpdatedAt = () => state.env.temp[state.env.temp.length - 1]?.t;

// Trả về lý do nếu chỉ số đang vượt ngưỡng báo cháy, ngược lại null
export function fireCondition(temp = latest('temp'), gas = latest('gas')) {
  if (gas >= T.gasFire) return `Khí gas (MQ-2) ${gas} vượt ngưỡng ${T.gasFire}`;
  if (temp >= T.tempFire) return `Nhiệt độ ${temp}°C vượt ngưỡng`;
  return null;
}
