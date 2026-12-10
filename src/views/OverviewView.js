import './OverviewView.css';
import { html, $, setHTML, setText } from '../utils/dom.js';
import { ui, notify, latest, freeCount, occupiedCount, lightsOnCount, manualLightCount, isEnvOnline, envUpdatedAt } from '../store.js';
import { SLOT_IDS, LIGHT_IDS } from '../config.js';
import { fmtDec, fmtTime, fmtInt } from '../utils/format.js';
import { tag, bindSegment } from '../components/ui/controls.js';
import { createLotMap } from '../components/ui/LotMap.js';
import { createLogList } from '../components/ui/LogList.js';

export function createOverviewView({ navigate }) {
  const el = html(`
    <section class="view">
      <div class="kpis">
        <button class="panel kpi" data-go="parking">
          <div class="k"><i class="ph ph-car-simple"></i>Chỗ trống<i class="ph ph-arrow-up-right go"></i></div>
          <div class="v num" data-k="free"></div><div class="d" data-k="freeD"></div>
        </button>
        <button class="panel kpi" data-go="lights">
          <div class="k"><i class="ph ph-lightbulb"></i>Đèn đang sáng<i class="ph ph-arrow-up-right go"></i></div>
          <div class="v num" data-k="light"></div><div class="d" data-k="lightD"></div>
        </button>
        <button class="panel kpi" data-go="safety">
          <div class="k"><i class="ph ph-cloud"></i>Khí gas<i class="ph ph-arrow-up-right go"></i></div>
          <div class="v num" data-k="gas"></div><div class="d" data-k="gasD"></div>
        </button>
        <button class="panel kpi fire" data-go="safety">
          <div class="k"><i class="ph ph-fire"></i>Báo cháy<i class="ph ph-arrow-up-right go"></i></div>
          <div class="v tagv" data-k="fire"></div><div class="d" data-k="fireD"></div>
        </button>
      </div>
      <div class="grid" style="margin-top:16px">
        <section class="panel s8">
          <div class="ph-head">
            <div class="ph-ico"><i class="ph ph-map-trifold"></i></div>
            <div><h2>Sơ đồ nhanh</h2><div class="sub">Bấm vào một ô để xem chi tiết</div></div>
            <div class="right"><div class="seg layer" role="group" aria-label="Lớp sơ đồ">
              <button data-value="slot">Chỗ đỗ</button><button data-value="lamp">Đèn</button>
            </div></div>
          </div>
          <div class="maps"></div>
        </section>
        <section class="panel s4">
          <div class="ph-head">
            <div class="ph-ico"><i class="ph ph-clock-counter-clockwise"></i></div>
            <div><h2>Sự kiện gần đây</h2></div>
            <div class="right"><button class="link" data-go="log">Xem tất cả</button></div>
          </div>
          <div class="logs"></div>
        </section>
      </div>
    </section>`);

  const k = name => $(`[data-k="${name}"]`, el);
  el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)));

  // Hai lớp sơ đồ, bấm ô sẽ mở tab chi tiết tương ứng
  const slotMap = createLotMap({ kind: 'slot', compact: true, onSelect: id => { ui.selectedSlot = id; navigate('parking'); } });
  const lampMap = createLotMap({ kind: 'lamp', compact: true, onSelect: id => { ui.selectedLight = id; navigate('lights'); } });
  $('.maps', el).append(slotMap.el, lampMap.el);
  let layer = 'slot';
  const setLayer = bindSegment($('.layer', el), v => { layer = v; notify(); });

  const log = createLogList({ limit: 7 });
  $('.logs', el).append(log.el);

  function update(state) {
    const f = state.fire, man = manualLightCount();
    setHTML(k('free'), `${freeCount()}<small>/ ${SLOT_IDS.length}</small>`);
    setText(k('freeD'), `${occupiedCount()} xe đang đỗ`);
    setHTML(k('light'), `${lightsOnCount()}<small>/ ${LIGHT_IDS.length}</small>`);
    setText(k('lightD'), man ? `${man} đèn đang chỉnh tay` : 'Tất cả đang tự động');
    const envOk = isEnvOnline();
    setHTML(k('gas'), `${fmtInt(latest('gas'))}<small>ADC</small>`);
    setText(k('gasD'), envOk ? `${fmtDec(latest('temp'))}°C · độ ẩm ${fmtInt(latest('hum'))}%` : `Dữ liệu cũ, cập nhật lúc ${fmtTime(envUpdatedAt())}`);
    setHTML(k('fire'), f.alarm ? tag('crit', 'fire', 'Đang báo cháy')
      : !envOk ? tag('crit', 'wifi-slash', 'Không xác định, mất kết nối')
      : f.suppressed ? tag('warn', 'bell-slash', 'Đã tắt, chỉ số còn cao')
      : tag('good', 'shield-check', 'An toàn'));
    setText(k('fireD'), `Quạt hút ${state.fan.on ? 'đang chạy' : 'đang nghỉ'}`);
    k('gas').classList.toggle('stale-val', !envOk);
    $('.kpi.fire', el).classList.toggle('alarm', f.alarm);

    setLayer(layer);
    slotMap.el.hidden = layer !== 'slot';
    lampMap.el.hidden = layer !== 'lamp';
    (layer === 'slot' ? slotMap : lampMap).update(state);
    log.update(state);
  }

  return { el, update };
}
