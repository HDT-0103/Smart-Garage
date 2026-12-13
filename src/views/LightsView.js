import './LightsView.css';
import { html, $, setText, setHTML } from '../utils/dom.js';
import { state as store, ui, notify, lightsOnCount, manualLightCount, isSlotOnline } from '../store.js';
import { LIGHT_IDS, T } from '../config.js';
import { now, fmtTime } from '../utils/format.js';
import { bindSegment } from '../components/ui/controls.js';
import { createLotMap } from '../components/ui/LotMap.js';
import { setLight, setLightMode, setAllLights } from '../logic/lights.js';

export function createLightsView() {
  const el = html(`
    <section class="view">
      <div class="grid">
        <section class="panel s8">
          <div class="ph-head">
            <div class="ph-ico"><i class="ph ph-lightbulb"></i></div>
            <div><h2>Hệ thống đèn</h2><div class="sub">Đèn chiếu sáng dùng cảm biến siêu âm tại A1</div></div>
            <div class="right">
              <button class="btn sm" data-all="auto"><i class="ph ph-magic-wand"></i>Tất cả tự động</button>
              <button class="btn sm" data-all="on"><i class="ph ph-lightbulb"></i>Bật hết</button>
              <button class="btn sm" data-all="off"><i class="ph ph-lightbulb-filament"></i>Tắt hết</button>
            </div>
          </div>
          <div class="map-host"></div>
          <div class="sonar" data-k="sonar">
            <div class="sn-head"><span class="sn-src"><i class="ph-bold ph-broadcast"></i></span><div><b>Cảm biến siêu âm</b><small data-k="snText"></small></div><b class="sn-val num" data-k="snVal"></b></div>
            <div class="sn-track">
              <span class="sn-wave"></span><span class="sn-wave"></span><span class="sn-wave"></span>
              <span class="sn-zone" data-k="zone"></span>
              <span class="sn-mark" data-k="mark"></span>
            </div>
            <div class="sn-axis"><span>0 cm</span><span>10</span><span>20</span><span>30</span><span>40+ cm</span></div>
          </div>
          <div class="legend">
            <span><i class="sw lon"></i>Đang sáng</span>
            <span><i class="sw loff"></i>Tắt</span>
            <span><i class="ph-bold ph-person-simple-walk" style="color:var(--accent)"></i>Đang có chuyển động</span>
            <span><b style="color:var(--accent);font-size:11px">TC</b>Chỉnh tay</span>
            <span><i class="ph-bold ph-wifi-slash" style="color:var(--crit)"></i>Mất tín hiệu</span>
          </div>
        </section>
        <section class="panel s4 lamp-detail" data-k="detail">
          <div class="ph-head"><div class="ph-ico"><i class="ph ph-info"></i></div><div><h2>Chi tiết đèn</h2><div class="sub">Chọn đèn trên sơ đồ</div></div></div>
          <div class="bulb-viz" data-k="bulb">
            <span class="halo"></span>
            <svg class="hold-ring" viewBox="0 0 120 120" aria-hidden="true"><circle class="track" cx="60" cy="60" r="54"/><circle class="prog" data-k="ring" cx="60" cy="60" r="54" pathLength="100"/></svg>
            <i class="ph-fill ph-lightbulb"></i>
            <span class="hold-n num" data-k="holdN"></span>
          </div>
          <div class="bulb-txt"><div class="t" data-k="title"></div><div class="d" data-k="why"></div></div>
          <div class="ctl-row">
            <div><div class="lbl">Chế độ</div><div class="hint" data-k="modeHint"></div></div>
            <div class="end"><div class="seg" data-k="mode" role="group" aria-label="Chế độ đèn">
              <button data-value="auto">Tự động</button><button data-value="manual">Chỉnh tay</button>
            </div></div>
          </div>
          <div class="ctl-row">
            <div><div class="lbl">Bật / tắt</div><div class="hint">Bấm sẽ chuyển đèn này sang chỉnh tay</div></div>
            <div class="end"><button class="switch" role="switch" data-k="switch" aria-label="Bật tắt đèn"></button></div>
          </div>
          <div class="facts">
            <div class="fact"><div class="k">Khoảng cách siêu âm</div><div class="v num" data-k="dist"></div></div>
            <div class="fact"><div class="k">Phát hiện gần nhất</div><div class="v num" data-k="seen"></div></div>
            <div class="fact"><div class="k">Đèn đang sáng</div><div class="v num" data-k="onCount"></div></div>
            <div class="fact"><div class="k">Đèn chỉnh tay</div><div class="v num" data-k="manCount"></div></div>
          </div>
        </section>
      </div>
    </section>`);

  const k = name => $(`[data-k="${name}"]`, el);
  const map = createLotMap({ kind: 'lamp', onSelect: id => { ui.selectedLight = id; notify(); } });
  $('.map-host', el).append(map.el);

  const setMode = bindSegment(k('mode'), mode => setLightMode(ui.selectedLight, mode));
  k('switch').addEventListener('click', () => setLight(ui.selectedLight, !store.lights[ui.selectedLight].on));
  el.querySelectorAll('[data-all]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.all;
    a === 'auto' ? setAllLights('auto') : setAllLights('manual', a === 'on');
  }));

  // Vòng đếm ngược thời gian giữ sáng, chạy mượt theo khung hình
  let ringLight = null;
  const ringLoop = () => {
    requestAnimationFrame(ringLoop);
    if (!ringLight || el.hidden) return;
    const L = ringLight, left = L.on && L.mode === 'auto' ? Math.max(0, L.holdUntil - now()) : 0;
    const frac = Math.min(1, left / T.lightHoldMs);
    k('ring').style.strokeDashoffset = 100 - frac * 100;
    const n = left > 0 ? Math.ceil(left / 1000) : '';
    if (k('holdN').textContent !== String(n)) k('holdN').textContent = n;
  };
  requestAnimationFrame(ringLoop);

  function update(state) {
    map.update(state, ui.selectedLight);
    const L = state.lights[ui.selectedLight];
    k('bulb').classList.toggle('on', L.on);
    k('detail').classList.toggle('lit', L.on);
    // Thanh siêu âm: 0..40 cm, vùng kích hoạt 2..lightDistCm
    const pct = v => `${Math.min(100, Math.max(0, v / 40 * 100))}%`;
    const zone = k('zone');
    zone.style.left = pct(2); zone.style.width = `calc(${pct(T.lightDistCm)} - ${pct(2)})`;
    const d = L.distance, near = d >= 2 && d <= T.lightDistCm;
    k('mark').style.left = pct(Math.min(d, 40));
    k('mark').hidden = d == null || d > 40;
    k('sonar').classList.toggle('hit', near);
    setHTML(k('snVal'), d == null ? '--' : d > 40 ? '>40<small>cm</small>' : `${d}<small>cm</small>`);
    setText(k('snText'), near ? 'Có vật trong vùng kích hoạt, đèn sẽ sáng' : `Kích hoạt khi có vật cách 2-${T.lightDistCm} cm`);
    ringLight = L;
    setText(k('title'), `Đèn ${L.id} · ${L.on ? 'đang sáng' : 'tắt'}`);
    const online = isSlotOnline(L.id);
    setText(k('why'), !online ? 'Mất kết nối với thiết bị, đang hiện trạng thái cuối cùng'
      : L.mode === 'manual' ? 'Đang giữ theo lệnh chỉnh tay'
      : L.on ? `Tự tắt sau ${Math.max(0, Math.ceil((L.holdUntil - now()) / 1000))} giây nếu không còn chuyển động`
      : 'Không có chuyển động gần đèn');
    setMode(L.mode);
    setText(k('modeHint'), L.mode === 'auto' ? `Sáng khi có vật cách cảm biến 2-${T.lightDistCm} cm` : 'Không tự bật/tắt');
    k('switch').setAttribute('aria-checked', L.on);
    k('switch').disabled = !online;
    k('mode').querySelectorAll('button').forEach(b => { b.disabled = !online; });
    setHTML(k('dist'), `${L.distance}<small>cm</small>`);
    setText(k('seen'), L.lastSeen ? fmtTime(L.lastSeen) : 'Chưa có');
    setText(k('onCount'), `${lightsOnCount()} / ${LIGHT_IDS.length}`);
    setText(k('manCount'), manualLightCount());
  }

  return { el, update };
}
