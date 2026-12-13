import './OverviewView.css';
import { html, $, setHTML, setText } from '../utils/dom.js';
import { ui, notify, latest, freeCount, occupiedCount, lightsOnCount, manualLightCount, isEnvOnline, envUpdatedAt } from '../store.js';
import { SLOT_IDS, LIGHT_IDS, T } from '../config.js';
import { fmtDec, fmtTime, fmtInt } from '../utils/format.js';
import { tag, bindSegment } from '../components/ui/controls.js';
import { createLotMap } from '../components/ui/LotMap.js';
import { createLogList } from '../components/ui/LogList.js';
import { countTo } from '../utils/countup.js';

export function createOverviewView({ navigate }) {
  const el = html(`
    <section class="view">
      <section class="hero">
        <div class="hero-3d"><div class="hero-loading"><i class="ph ph-cube"></i>Đang dựng mô hình 3D...</div></div>
        <div class="hero-top">
          <div class="eyebrow"><span class="pulse"></span>Tầng hầm B1 · Mô hình nhóm 16</div>
          <h2 class="hero-title" data-k="heroTitle"></h2>
          <p class="hero-sub" data-k="heroSub"></p>
        </div>
        <div class="hero-stats">
          <div class="hstat"><i class="ph ph-thermometer"></i><div><span>Nhiệt độ</span><b class="num" data-k="hTemp"></b></div></div>
          <div class="hstat"><i class="ph ph-drop"></i><div><span>Độ ẩm</span><b class="num" data-k="hHum"></b></div></div>
          <div class="hstat" data-k="hGasBox"><i class="ph ph-cloud-warning"></i><div><span>MQ-2 gas</span><b class="num" data-k="hGas"></b></div></div>
          <div class="hstat" data-k="hAirBox"><i class="ph ph-wind"></i><div><span>MQ-135</span><b class="num" data-k="hAir"></b></div></div>
        </div>
      </section>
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

  // Mô hình 3D: tải Three.js sau khi trang đã hiện để trang mở nhanh.
  // Máy không hỗ trợ WebGL thì dùng sơ đồ 2D thay thế.
  let g3d = null, lastState = null;
  const host = $('.hero-3d', el);
  const go = (tab, id) => {
    if (tab === 'parking' && id) ui.selectedSlot = id;
    if (tab === 'lights' && id) ui.selectedLight = id;
    navigate(tab);
  };
  import('../components/Garage3D.js')
    .then(m => {
      g3d = m.createGarage3D({ onSelect: go });
      host.replaceChildren(g3d.el);
      if (lastState) g3d.update(lastState);
    })
    .catch(err => {
      console.warn(`[3D] Không dựng được mô hình 3D, dùng sơ đồ 2D: ${err?.message}\n${err?.stack ?? ''}`);
      const flat = createLotMap({ kind: 'slot', onSelect: id => go('parking', id) });
      host.classList.add('flat');
      host.replaceChildren(flat.el);
      g3d = { update: s => flat.update(s) };
      if (lastState) g3d.update(lastState);
    });

  function heroStatus(state, envOk) {
    const f = state.fire, gas = latest('gas');
    if (f.alarm) return { kind: 'crit', title: 'Đang báo cháy', sub: 'Còi và đèn đỏ đang bật. Kiểm tra hiện trường, xử lý xong thì tắt báo cháy trong tab An toàn.' };
    if (!envOk) return { kind: 'crit', title: 'Mất kết nối ESP32', sub: 'Đang hiển thị giá trị cuối cùng nhận được. Logic an toàn vẫn chạy trên mạch.' };
    if (gas >= T.gasFanOn) return { kind: 'warn', title: 'Khí gas đang cao', sub: `MQ-2 ${fmtInt(gas)} ADC, quạt hút ${state.fan.on ? 'đang chạy' : 'chưa chạy'}. Quạt tắt khi gas về dưới ${T.gasFanOff}.` };
    if (f.suppressed) return { kind: 'warn', title: 'Đã tắt báo cháy', sub: 'Chỉ số vẫn còn cao, hệ thống tiếp tục theo dõi.' };
    return { kind: 'good', title: 'Mọi hệ thống ổn định', sub: `${freeCount()}/${SLOT_IDS.length} chỗ trống · quạt ${state.fan.on ? 'đang chạy' : 'nghỉ'} · đèn ${lightsOnCount() ? 'đang sáng' : 'tắt'}` };
  }

  function update(state) {
    lastState = state;
    g3d?.update(state);
    const envOkHero = isEnvOnline(), hs = heroStatus(state, envOkHero);
    setText(k('heroTitle'), hs.title);
    setText(k('heroSub'), hs.sub);
    $('.hero', el).dataset.kind = hs.kind;
    countTo(k('hTemp'), latest('temp'), { dec: 1, suffix: '<small>°C</small>' });
    countTo(k('hHum'), latest('hum'), { suffix: '<small>%</small>' });
    countTo(k('hGas'), latest('gas'), { suffix: '<small>ADC</small>' });
    countTo(k('hAir'), latest('air'), { suffix: '<small>ADC</small>' });
    const lv = (v, on, fire) => (fire != null && v >= fire ? 'crit' : v >= on ? 'warn' : '');
    k('hGasBox').dataset.lv = lv(latest('gas'), T.gasFanOn, T.gasFire);
    k('hAirBox').dataset.lv = lv(latest('air'), T.airFanOn);
    $('.hero-stats', el).classList.toggle('stale-val', !envOkHero);

    const f = state.fire, man = manualLightCount();
    countTo(k('free'), freeCount(), { suffix: `<small>/ ${SLOT_IDS.length}</small>` });
    setText(k('freeD'), `${occupiedCount()} xe đang đỗ`);
    countTo(k('light'), lightsOnCount(), { suffix: `<small>/ ${LIGHT_IDS.length}</small>` });
    setText(k('lightD'), man ? `${man} đèn đang chỉnh tay` : 'Tất cả đang tự động');
    const envOk = isEnvOnline();
    countTo(k('gas'), latest('gas'), { suffix: '<small>ADC</small>' });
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
