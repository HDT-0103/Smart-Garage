// Bộ mô phỏng thay cho phần cứng, chỉ chạy khi web chưa nối backend (LIVE = false, xem src/config.js).
// Chế độ thật dùng src/services/backend.js thay cho file này.
import { state, notify, latest, isFree, deviceOfRow } from '../store.js';
import { SLOT_IDS, COLS, LANES, DEVICES, T } from '../config.js';
import { now, rnd, pick } from '../utils/format.js';
import { addLog } from '../logic/log.js';
import { ingestEnv } from '../logic/environment.js';
import { onMotion, tickAutoLights } from '../logic/lights.js';
import { setOccupied } from '../logic/parking.js';
import { deviceSeen, checkDevices } from '../logic/devices.js';

const sim = {
  leakUntil: 0,
  down: {},     // { deviceId: thời điểm tự kết nối lại }
  backlog: {},  // { deviceId: [việc chờ gửi khi thiết bị có mạng lại] }
};
const laneOf = row => LANES.findIndex(l => l.includes(row));
const deviceName = id => DEVICES.find(d => d.id === id).name;

/* ---------- Mất kết nối giả lập ---------- */
export const simIsDown = id => id in sim.down;
const slotDown = slotId => simIsDown(deviceOfRow(slotId[0]));

export function simDisconnect(id, ms = 30000) {
  if (simIsDown(id)) return;
  sim.down[id] = now() + ms;
  addLog('device', '', 'plugs', `Mô phỏng: ngắt mạng ${deviceName(id)} trong ${ms / 1000} giây`);
}

export function simReconnect(id) {
  if (!simIsDown(id)) return;
  delete sim.down[id];
  (sim.backlog[id] ?? []).forEach(fn => fn());
  sim.backlog[id] = [];
  deviceSeen(id);
  checkDevices();
}

/* ---------- Môi trường ---------- */
function seedHistory() {
  const t0 = now() - T.historyLen * T.envMs;
  let temp = 29.2, hum = 66, gas = 850, air = 920; // gas, air: ADC 0..4095
  for (let i = 0; i < T.historyLen; i++) {
    temp += rnd(-.15, .15); hum += rnd(-.6, .6); gas += rnd(-30, 30) + (850 - gas) * .1; air += rnd(-30, 30) + (920 - air) * .1;
    const t = t0 + i * T.envMs;
    state.env.temp.push({ t, v: +temp.toFixed(1) });
    state.env.hum.push({ t, v: +hum.toFixed(1) });
    state.env.gas.push({ t, v: Math.round(gas) });
    state.env.air.push({ t, v: Math.round(air) });
  }
}

function envTick() {
  if (simIsDown('main')) return; // ESP32 trung tâm mất mạng thì không có số liệu mới
  const leaking = now() < sim.leakUntil;
  let temp = latest('temp'), hum = latest('hum'), gas = latest('gas'), air = latest('air');
  temp += rnd(-.15, .15) + (29.3 - temp) * .05 + (leaking ? rnd(.6, 1.4) : 0);
  hum += rnd(-.6, .6) + (66 - hum) * .05;
  gas += rnd(-30, 30) + (leaking ? rnd(380, 460) : 0);
  gas = state.fan.on ? gas - Math.max(0, gas - 850) * .16 : gas + (850 - gas) * .03;
  air += rnd(-30, 30) + (leaking ? rnd(150, 250) : 0);
  air = state.fan.on ? air - Math.max(0, air - 920) * .16 : air + (920 - air) * .03;
  const adc = v => Math.min(4095, Math.max(0, Math.round(v)));
  ingestEnv({ t: now(), temp: +temp.toFixed(1), hum: +hum.toFixed(1), gas: adc(gas), air: adc(air) });
}

/* ---------- Xe và người trên lối đi ---------- */
export function simCarArrive(id) {
  const candidates = SLOT_IDS.filter(i => isFree(i) && !slotDown(i));
  const target = id && isFree(id) && !slotDown(id) ? state.slots[id] : candidates.length ? state.slots[pick(candidates)] : null;
  if (!target) { addLog('park', 'warn', 'prohibit', 'Xe tới nhưng bãi đã hết chỗ'); return; }
  target.pending = true;
  addLog('park', 'on', 'car-simple', `Xe vào hầm, hướng tới ô ${target.id}`);
  state.movers.push({ kind: 'car', lane: laneOf(target.row), col: 1, to: target.col, onArrive: () => {
    const park = () => setOccupied(target.id, true, T.fieldCar);
    const dev = deviceOfRow(target.row);
    if (simIsDown(dev)) (sim.backlog[dev] ??= []).push(park); // thiết bị mất mạng: web chỉ biết khi có lại
    else park();
  }});
}

export function simCarLeave(id) {
  const occupied = SLOT_IDS.filter(i => state.slots[i].occupied && !slotDown(i));
  const target = id && state.slots[id].occupied && !slotDown(id) ? state.slots[id] : occupied.length ? state.slots[pick(occupied)] : null;
  if (!target) return;
  setOccupied(target.id, false, T.fieldEmpty);
  state.movers.push({ kind: 'car', lane: laneOf(target.row), col: target.col, to: 1 });
}

function addWalker() {
  const lane = Math.floor(Math.random() * LANES.length);
  addLog('light', '', 'person-simple-walk', `Phát hiện người đi bộ ở lối đi ${LANES[lane].join('-')}`);
  state.movers.push({ kind: 'walk', lane, col: COLS[0], to: COLS.at(-1) });
}

// Nút mô phỏng: thêm người rồi chạy ngay một nhịp để đèn đầu tiên sáng tức thì
export function simWalker() {
  addWalker();
  motionTick();
}

export function simGasLeak() {
  sim.leakUntil = now() + 24000;
  addLog('fire', 'warn', 'cloud-warning', 'Mô phỏng: bắt đầu rò rỉ gas');
  envTick();
}

function motionTick() {
  const t = now();

  // Hết thời gian ngắt mạng thì tự kết nối lại
  Object.entries(sim.down).forEach(([id, until]) => { if (t >= until) simReconnect(id); });

  // Thiết bị còn mạng gửi nhịp tín hiệu kèm cường độ WiFi
  DEVICES.forEach(d => { if (!simIsDown(d.id)) deviceSeen(d.id, Math.round(rnd(-72, -52))); });

  // Ô nào có xe/người đi ngang thì cảm biến siêu âm ở đó đo được khoảng cách gần
  const near = new Set();
  state.movers = state.movers.filter(m => {
    LANES[m.lane].forEach(r => near.add(r + m.col));
    if (m.col === m.to) { m.onArrive?.(); return false; }
    m.col += m.to > m.col ? 1 : -1;
    return true;
  });
  SLOT_IDS.forEach(id => {
    if (slotDown(id)) return; // thiết bị khu này mất mạng, web không nhận được số đo
    onMotion(id, Math.round(near.has(id) ? rnd(4, 18) : rnd(250, 380)));
    const s = state.slots[id];
    s.field = Math.round((s.occupied ? T.fieldCar : T.fieldEmpty) + rnd(-4, 4));
  });

  // Giao thông ngẫu nhiên
  const r = Math.random();
  if (r < .025) simCarArrive();
  else if (r < .045) simCarLeave();
  else if (r < .065) addWalker();

  checkDevices();
  tickAutoLights();
  notify();
}

export function startSimulator() {
  seedHistory();
  setInterval(envTick, T.envMs);
  setInterval(motionTick, T.motionMs);
}
