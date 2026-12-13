import './DevicesView.css';
import { html, $, setHTML, setText } from '../utils/dom.js';
import { notify } from '../store.js';
import { DEVICES, T, LIVE } from '../config.js';
import { fmtTime, fmtDur, fmtAgo, now } from '../utils/format.js';
import { tag } from '../components/ui/controls.js';
import { simIsDown, simDisconnect, simReconnect } from '../services/simulator.js';

const signal = rssi => (rssi >= -60 ? 'Mạnh' : rssi >= -70 ? 'Trung bình' : 'Yếu');

export function createDevicesView() {
  const el = html(`
    <section class="view">
      <section class="panel dev-summary">
        <div class="ph-ico"><i class="ph ph-cpu"></i></div>
        <div>
          <div class="hero-num num" data-k="count"></div>
          <div class="sub" data-k="rule"></div>
        </div>
      </section>
      <section class="panel flow-panel">
        <div class="ph-head">
          <div class="ph-ico"><i class="ph ph-flow-arrow"></i></div>
          <div><h2>Đường đi dữ liệu</h2><div class="sub" data-k="flowSub"></div></div>
        </div>
        <div class="flow" data-k="flow">
          ${[['cpu', 'ESP32', 'Đọc cảm biến'], ['broadcast', 'MQTT broker', 'Mosquitto'], ['hard-drives', 'Backend', 'Node.js'], ['browser', 'Dashboard', 'Trang web này']]
            .map(([ic, n, d], i) => `${i ? `<div class="flink" data-l="${i}"><i></i><i></i><i></i></div>` : ''}<div class="node" data-n="${i}"><span class="ni"><i class="ph-bold ph-${ic}"></i></span><b>${n}</b><small>${d}</small></div>`).join('')}
        </div>
      </section>
      <div class="grid dev-grid"></div>
    </section>`);
  const k = name => $(`[data-k="${name}"]`, el);
  const grid = $('.dev-grid', el);

  const cards = DEVICES.map(d => {
    const c = html(`
      <section class="panel s4 dev-card">
        <div class="ph-head">
          <div class="ph-ico"><i class="ph ph-cpu"></i></div>
          <div><h2>${d.name}</h2><div class="sub">${d.role}</div></div>
        </div>
        <div class="dev-viz">
          <svg class="esp-chip" viewBox="0 0 120 84" aria-hidden="true">
            <path class="ant" d="M30 10 h10 v-6 h8 v6 h8 v-6 h8 v6 h8 v-6 h8 v6 h10"/>
            ${Array.from({ length: 8 }, (_, i) => `<line x1="${18 + i * 12}" y1="70" x2="${18 + i * 12}" y2="80"/><line x1="8" y1="${24 + i * 6}" x2="16" y2="${24 + i * 6}"/><line x1="104" y1="${24 + i * 6}" x2="112" y2="${24 + i * 6}"/>`).join('')}
            <rect class="body" x="16" y="14" width="88" height="56" rx="6"/>
            <rect class="shield" x="30" y="24" width="60" height="34" rx="3"/>
            <text x="60" y="45">ESP32</text>
            <circle class="led" cx="96" cy="62" r="3.5"/>
          </svg>
          <div class="dev-side">
            <div class="dev-tag"></div>
            <div class="wifi" data-f="bars"><i></i><i></i><i></i><i></i><span data-f="sig"></span></div>
          </div>
        </div>
        <div class="facts">
          <div class="fact"><div class="k">Nhận dữ liệu gần nhất</div><div class="v num" data-f="seen"></div></div>
          <div class="fact"><div class="k">Tín hiệu WiFi</div><div class="v num" data-f="rssi"></div></div>
          <div class="fact"><div class="k" data-f="sinceK"></div><div class="v num" data-f="since"></div></div>
          <div class="fact"><div class="k">Trong khoảng</div><div class="v num" data-f="dur"></div></div>
        </div>
        <div class="dev-act"><button class="btn sm" data-f="sim"></button></div>
      </section>`);
    const f = name => $(`[data-f="${name}"]`, c);
    f('sim').hidden = LIVE; // nút giả lập chỉ có ở chế độ mô phỏng
    f('sim').addEventListener('click', () => {
      simIsDown(d.id) ? simReconnect(d.id) : simDisconnect(d.id);
      notify();
    });
    grid.append(c);
    return { d, c, f, seen: null };
  });

  function update(state) {
    const shown = DEVICES.filter(d => state.devices[d.id].known);
    const online = shown.filter(d => state.devices[d.id].online).length;
    setHTML(k('count'), shown.length
      ? `${online}<span>/ ${shown.length} thiết bị đang kết nối</span>`
      : `0<span> thiết bị, chưa có ESP32 nào kết nối tới MQTT broker</span>`);
    setText(k('rule'), LIVE
      ? 'ESP32 báo "online" khi kết nối MQTT. Mất điện hoặc rớt mạng thì broker tự báo "offline" (MQTT Last Will).'
      : `Mỗi ESP32 gửi nhịp tín hiệu mỗi giây. Quá ${T.staleMs / 1000} giây không nhận được gì thì coi là mất kết nối.`);

    const L = state.link;
    const anyOn = shown.some(d => state.devices[d.id].online);
    const links = L.live ? [anyOn, L.broker, L.connected] : ['sim', 'sim', 'sim'];
    links.forEach((ok, i) => { $(`[data-l="${i + 1}"]`, el).className = 'flink ' + (ok === 'sim' ? 'is-sim' : ok ? 'is-ok' : 'is-down'); });
    [anyOn, L.live ? L.broker : 'sim', L.live ? L.connected : 'sim', true].forEach((ok, i) => {
      $(`[data-n="${i}"]`, el).className = 'node ' + (ok === 'sim' ? 'is-sim' : ok ? 'is-ok' : 'is-down');
    });
    setText(k('flowSub'), L.live ? 'ESP32 gửi qua MQTT, backend chuyển tiếp lên trang web. Đoạn đứt màu đỏ là chỗ đang mất kết nối.'
      : 'Đang mô phỏng: dữ liệu tạo ngay trong trình duyệt. Mở trang với ?backend=http://localhost:3001 để dùng đường thật.');

    cards.forEach(card => {
      const { d, c, f } = card;
      const s = state.devices[d.id];
      c.hidden = !s.known; // chế độ thật: ẩn ESP32 chưa từng kết nối
      if (!s.known) return;
      c.classList.toggle('off', !s.online);
      setHTML($('.dev-tag', c), s.online ? tag('good', 'wifi-high', 'Đang kết nối') : tag('crit', 'wifi-slash', 'Mất kết nối'));
      setText(f('seen'), s.lastSeen ? fmtAgo(s.lastSeen) : '--');
      const bars = !s.online || s.rssi == null ? 0 : s.rssi >= -55 ? 4 : s.rssi >= -65 ? 3 : s.rssi >= -75 ? 2 : 1;
      f('bars').dataset.n = bars;
      setText(f('sig'), s.online && s.rssi != null ? signal(s.rssi) : 'Không có sóng');
      // Đèn trên chip chớp mỗi lần nhận dữ liệu
      if (card.seen !== s.lastSeen) {
        card.seen = s.lastSeen;
        c.classList.remove('rx'); void c.offsetWidth; c.classList.add('rx');
      }
      setHTML(f('rssi'), s.online && s.rssi != null ? `${s.rssi}<small>dBm · ${signal(s.rssi)}</small>` : '--');
      setText(f('sinceK'), s.online ? 'Kết nối từ' : 'Mất kết nối từ');
      setText(f('since'), fmtTime(s.changedAt));
      setText(f('dur'), fmtDur(now() - s.changedAt));
      const down = simIsDown(d.id);
      setHTML(f('sim'), down ? '<i class="ph ph-plugs-connected"></i>Giả lập kết nối lại' : '<i class="ph ph-plugs"></i>Giả lập mất kết nối');
    });
  }

  return { el, update };
}
