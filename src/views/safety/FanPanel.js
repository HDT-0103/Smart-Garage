// Panel quạt hút: chế độ, bật/tắt, thông tin lượt hút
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
    setText(k('drop'), F.on && F.peakGas ? `${Math.max(0, F.peakGas - gas)} ADC` : '--');
  }

  return { el, update };
}
