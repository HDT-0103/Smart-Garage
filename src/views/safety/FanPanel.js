// Panel quạt hút: chế độ, bật/tắt, thông tin lượt hút
import './FanPanel.css';
import { html, $, setText, setHTML } from '../../utils/dom.js';
import { latest, isEnvOnline } from '../../store.js';
import { T } from '../../config.js';
import { now, fmtDur } from '../../utils/format.js';
import { tag, bindSegment, lostTag } from '../../components/ui/controls.js';
import { setFanMode, toggleFanManual } from '../../logic/fan.js';

export function createFanPanel() {
  const el = html(`
    <section class="panel s5">
      <div class="ph-head">
        <div class="ph-ico"><i class="ph ph-fan"></i></div>
        <div><h2>Quạt hút khí độc</h2><div class="sub" data-k="sub"></div></div>
        <div class="right" data-k="tag"></div>
      </div>
      <div class="fan-viz" data-k="viz">
        <div class="fan-disc">
          <svg viewBox="-50 -50 100 100" class="fan-rotor" aria-hidden="true">
            ${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a})" d="M0,-6 C10,-14 14,-34 4,-42 C-4,-46 -10,-40 -9,-30 C-8,-20 -6,-12 0,-6Z"/>`).join('')}
            <circle r="9" class="hub"/><circle r="3.5" class="cap"/>
          </svg>
        </div>
        <div class="wind" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
        <div class="fan-read">
          <div><span>MQ-2 gas</span><b class="num" data-k="gasNow"></b><em data-k="gasLv"></em></div>
          <div><span>MQ-135 không khí</span><b class="num" data-k="airNow"></b><em data-k="airLv"></em></div>
        </div>
      </div>
      <div class="ctl-row first">
        <div class="lbl">Chế độ</div>
        <div class="end"><div class="seg" data-k="mode" role="group" aria-label="Chế độ quạt">
          <button data-value="auto">Tự động</button><button data-value="manual">Chỉnh tay</button>
        </div></div>
      </div>
      <div class="ctl-row">
        <div><div class="lbl">Bật / tắt quạt</div><div class="hint" data-k="hint"></div></div>
        <div class="end"><button class="switch" role="switch" data-k="switch" aria-label="Bật tắt quạt"></button></div>
      </div>
      <div class="facts">
        <div class="fact"><div class="k">Lượt chạy này</div><div class="v num" data-k="run"></div></div>
        <div class="fact"><div class="k">Tổng hôm nay</div><div class="v num" data-k="today"></div></div>
        <div class="fact"><div class="k">Gas cao nhất lượt này</div><div class="v num" data-k="peak"></div></div>
        <div class="fact"><div class="k">Đã hút giảm từ đỉnh</div><div class="v num" data-k="drop"></div></div>
      </div>
    </section>`);

  const k = name => $(`[data-k="${name}"]`, el);
  const setMode = bindSegment(k('mode'), setFanMode);
  k('switch').addEventListener('click', toggleFanManual);

  function update(state) {
    const F = state.fan, gas = latest('gas'), online = isEnvOnline();
    const run = F.on ? now() - F.startedAt : 0;
    setText(k('sub'), `Tự chạy khi MQ-2 hoặc MQ-135 từ ${T.gasFanOn}, tự tắt khi cả hai ≤ ${T.gasFanOff} (ADC)`);
    setHTML(k('tag'), !online ? lostTag() : F.on ? tag('on', 'fan', 'Đang chạy') : tag('idle', 'pause', 'Đang nghỉ'));
    setMode(F.mode);
    k('switch').setAttribute('aria-checked', F.on);
    k('switch').disabled = !online;
    k('mode').querySelectorAll('button').forEach(b => { b.disabled = !online; });
    setText(k('hint'), online ? 'Bấm sẽ chuyển sang chỉnh tay' : 'Mất kết nối ESP32 trung tâm, không gửi được lệnh');
    setText(k('run'), F.on ? fmtDur(run) : 'Không chạy');
    setText(k('today'), fmtDur(F.todayMs + run));
    setText(k('peak'), F.on && F.peakGas ? `${F.peakGas} ADC` : '--');
    k('viz').classList.toggle('on', F.on && online);
    setHTML(k('gasNow'), `${gas ?? '--'}<small>ADC</small>`);
    const lv = gas >= T.gasFire ? ['crit', 'Mức báo cháy'] : gas >= T.gasFanOn ? ['warn', 'Cao, cần hút'] : gas > T.gasFanOff ? ['mid', 'Hơi cao'] : ['good', 'Bình thường'];
    k('gasLv').className = lv[0];
    setText(k('gasLv'), lv[1]);
    const air = latest('air');
    setHTML(k('airNow'), `${air ?? '--'}<small>ADC</small>`);
    const la = air >= T.airFanOn ? ['warn', 'Cao, cần hút'] : air > T.airFanOff ? ['mid', 'Hơi cao'] : ['good', 'Bình thường'];
    k('airLv').className = la[0];
    setText(k('airLv'), la[1]);
    setText(k('drop'), F.on && F.peakGas ? `${Math.max(0, F.peakGas - gas)} ADC` : '--');
  }

  return { el, update };
}
