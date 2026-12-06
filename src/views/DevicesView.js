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
        <div class="dev-tag"></div>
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
    return { d, c, f };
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

    cards.forEach(({ d, c, f }) => {
      const s = state.devices[d.id];
      c.hidden = !s.known; // chế độ thật: ẩn ESP32 chưa từng kết nối
      if (!s.known) return;
      c.classList.toggle('off', !s.online);
      setHTML($('.dev-tag', c), s.online ? tag('good', 'wifi-high', 'Đang kết nối') : tag('crit', 'wifi-slash', 'Mất kết nối'));
      setText(f('seen'), s.lastSeen ? fmtAgo(s.lastSeen) : '--');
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
