// Kết nối Web <-> Backend (thư mục backend/), dùng khi LIVE = true (xem src/config.js).
//
//   Nhận:  EventSource GET /api/events  (Server-Sent Events, backend tự đẩy mỗi khi ESP32 gửi MQTT)
//   Gửi:   fetch POST /api/cmd/...      (backend publish MQTT xuống ESP32)
//
// Mỗi sự kiện nhận được chỉ gọi một hàm trong src/logic/, giống như simulator.js làm ở chế độ mô phỏng.
import { BACKEND_URL } from '../config.js';
import { api } from './auth.js';
import { state, notify, deviceOfRow } from '../store.js';
import { addLog } from '../logic/log.js';
import { ingestEnv, loadEnvHistory } from '../logic/environment.js';
import { setOccupied } from '../logic/parking.js';
import { onMotion, applyLightState } from '../logic/lights.js';
import { applyFanState } from '../logic/fan.js';
import { applyFireState } from '../logic/fire.js';
import { deviceSeen, setDeviceStatus } from '../logic/devices.js';

// Mục nào backend chưa nhận được lần nào (updatedAt = null) thì bỏ qua, giữ giá trị mặc định
const received = x => x?.updatedAt != null;

// Sự kiện backend gửi -> hàm logic xử lý
const HANDLERS = {
  snapshot(s) {
    setBroker(s.broker?.connected, true);
    // Ghi nhật ký chỉ khi ESP32 đổi trạng thái trong lúc web mất kết nối backend, không ghi lần tải trang đầu
    Object.values(s.devices ?? {}).forEach(d => {
      if (received(d)) setDeviceStatus(d.id, d.online, { quiet: !state.devices[d.id]?.known, rssi: d.rssi });
    });
    loadEnvHistory(s.env ?? []);
    Object.values(s.slots ?? {}).forEach(x => { if (received(x)) setOccupied(x.id, x.occupied, x.field, { quiet: true }); });
    Object.values(s.lights ?? {}).forEach(x => { if (received(x)) applyLightState(x.id, x); });
    if (received(s.fan)) applyFanState(s.fan, { quiet: true });
    if (received(s.fire)) applyFireState(s.fire, { quiet: true });
  },
  env(r) { deviceSeen('main', r.rssi); ingestEnv(r); },
  slot(x) { deviceSeen(deviceOfRow(x.id[0])); setOccupied(x.id, x.occupied, x.field); },
  motion(m) { deviceSeen(deviceOfRow(m.slotId[0])); onMotion(m.slotId, m.distance); notify(); },
  light(x) { deviceSeen(deviceOfRow(x.id[0])); applyLightState(x.id, x); },
  fan(x) { deviceSeen('main'); applyFanState(x); },
  fire(x) { deviceSeen('main'); applyFireState(x); },
  device(d) { setDeviceStatus(d.id, d.online); },
  broker(b) { setBroker(b.connected); },
};

function setBroker(connected, quiet = false) {
  if (state.link.broker === !!connected) return;
  state.link.broker = !!connected;
  if (!quiet) addLog('sys', connected ? 'good' : 'crit', connected ? 'plugs-connected' : 'plugs',
    connected ? 'Backend đã kết nối MQTT broker' : 'Backend mất kết nối MQTT broker');
  notify();
}

function setLink(connected) {
  if (state.link.connected === connected) return;
  state.link.connected = connected;
  addLog('sys', connected ? 'good' : 'crit', connected ? 'plugs-connected' : 'plugs',
    connected ? `Đã kết nối backend ${BACKEND_URL}` : `Mất kết nối backend ${BACKEND_URL}, đang thử lại...`);
}

async function openStream() {
  const cloud = import.meta.env.PROD && import.meta.env.VITE_BACKEND_URL;
  let suffix = '';
  if (cloud) {
    const res = await api('/api/stream-ticket', { method: 'POST' });
    if (!res.ok || !res.data?.ticket) {
      setLink(false);
      if (res.status !== 401) setTimeout(openStream, 3000);
      return;
    }
    suffix = '?ticket=' + encodeURIComponent(res.data.ticket);
  }
  const es = new EventSource(`${BACKEND_URL}/api/events${suffix}`);
  es.addEventListener('open', () => setLink(true));
  es.addEventListener('error', () => {
    setLink(false);
    es.close();
    setTimeout(openStream, 3000);
  }, { once: true });
  Object.entries(HANDLERS).forEach(([event, fn]) => {
    es.addEventListener(event, e => fn(JSON.parse(e.data)));
  });

}

export function connectBackend() {
  openStream();
  // Đồng hồ, thời gian chạy quạt, "x giây trước"... cần vẽ lại mỗi giây
  setInterval(notify, 1000);
}

// Gửi lệnh tới backend. Trả về true nếu backend đã publish xuống MQTT.
export async function postCommand(path, body = {}) {
  const res = await api(path, { method: 'POST', body }); // kèm token đăng nhập
  if (res.ok) {
    dispatchEvent(new CustomEvent('garage:command', { detail: { path } })); // để nhật ký thao tác tải lại
    return true;
  }
  addLog('sys', 'crit', 'warning', `Không gửi được lệnh ${path}: ${res.data.error ?? `HTTP ${res.status}`}`);
  return false;
}
