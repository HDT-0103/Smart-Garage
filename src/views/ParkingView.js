import './ParkingView.css';
import { html, $, setHTML, setText } from '../utils/dom.js';
import { state as store, ui, notify, isFree, freeCount, isSlotOnline } from '../store.js';
import { ROWS, COLS, SLOT_IDS } from '../config.js';
import { now, fmtDur } from '../utils/format.js';
import { tag, lostTag } from '../components/ui/controls.js';
import { createLotMap } from '../components/ui/LotMap.js';
import { simCarArrive, simCarLeave } from '../services/simulator.js';

export function createParkingView() {
  const el = html(`
    <section class="view">
      <div class="grid">
        <section class="panel s8">
          <div class="ph-head">
            <div class="ph-ico"><i class="ph ph-map-trifold"></i></div>
            <div><h2>Bản đồ chỗ đỗ</h2><div class="sub">Cảm biến từ trường dưới mỗi ô · xe vào từ cột 1</div></div>
            <div class="right"><div class="hero-num num" data-k="free"></div></div>
          </div>
          <div class="map-host"></div>
          <div class="legend">
            <span><i class="sw free"></i>Trống</span>
            <span><i class="sw occ"></i>Có xe</span>
            <span><i class="sw pend"></i>Xe đang vào</span>
            <span><i class="ph-bold ph-arrow-fat-right"></i>Lối vào</span>
            <span><i class="ph-bold ph-wifi-slash" style="color:var(--crit)"></i>Mất tín hiệu</span>
          </div>
        </section>
        <section class="panel s4">
          <div class="ph-head"><div class="ph-ico"><i class="ph ph-info"></i></div><div><h2>Chi tiết ô đỗ</h2><div class="sub">Chọn ô trên bản đồ</div></div></div>
          <div class="big-id"><div class="bx" data-k="box"></div><div><div class="t" data-k="title"></div><div data-k="tag"></div></div></div>
          <div class="facts">
            <div class="fact"><div class="k">Cảm biến từ trường</div><div class="v num" data-k="field"></div></div>
            <div class="fact"><div class="k" data-k="sinceK"></div><div class="v num" data-k="since"></div></div>
            <div class="fact"><div class="k">Hàng</div><div class="v" data-k="row"></div></div>
            <div class="fact"><div class="k">Cột</div><div class="v" data-k="col"></div></div>
          </div>
          <div class="sim-action"><button class="btn" data-k="toggle"></button></div>
          <div class="rows" data-k="rows"></div>
        </section>
      </div>
    </section>`);

  const k = name => $(`[data-k="${name}"]`, el);
  const map = createLotMap({ kind: 'slot', onSelect: id => { ui.selectedSlot = id; notify(); } });
  $('.map-host', el).append(map.el);

  k('toggle').addEventListener('click', () => {
    const s = store.slots[ui.selectedSlot];
    s.occupied ? simCarLeave(s.id) : simCarArrive(s.id);
  });

  function update(state) {
    map.update(state, ui.selectedSlot);
    setHTML(k('free'), `${freeCount()}<span>/ ${SLOT_IDS.length} trống</span>`);

    const s = state.slots[ui.selectedSlot];
    k('box').className = 'bx ' + (s.occupied ? 'occ' : 'free');
    setHTML(k('box'), s.occupied ? '<i class="ph-fill ph-car-simple"></i>' : '<i class="ph-bold ph-check"></i>');
    setText(k('title'), `Ô ${s.id}`);
    const online = isSlotOnline(s.id);
    setHTML(k('tag'), !online ? lostTag() : s.pending ? tag('on', 'car-simple', 'Xe đang vào') : s.occupied ? tag('idle', 'car-simple', 'Có xe') : tag('good', 'check', 'Trống'));
    setHTML(k('field'), `${s.field}<small>µT</small>`);
    setText(k('sinceK'), s.occupied ? 'Đã đỗ được' : 'Đã trống được');
    setText(k('since'), s.pending ? 'Xe đang vào' : fmtDur(now() - s.since));
    setText(k('row'), s.row);
    setText(k('col'), s.col);
    k('toggle').disabled = s.pending || !online;
    setHTML(k('toggle'), !online ? '<i class="ph ph-wifi-slash"></i>Khu này mất kết nối'
      : s.occupied ? '<i class="ph ph-arrow-square-out"></i>Giả lập xe ra' : '<i class="ph ph-car-simple"></i>Giả lập xe vào ô này');

    setHTML(k('rows'), ROWS.map(r => {
      const ids = COLS.map(c => r + c);
      return `<div class="rowav"><b>Hàng ${r}</b>
        <div class="pips">${ids.map(id => `<i class="${isFree(id) ? 'f' : 'o'}"></i>`).join('')}</div>
        <span class="c num">${ids.filter(isFree).length}/${COLS.length} trống</span></div>`;
    }).join(''));
  }

  return { el, update };
}
