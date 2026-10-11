// Sơ đồ bãi đỗ dạng lưới: hàng A-D, cột 1-5, có lối đi giữa từng cặp hàng.
// Dùng chung cho 2 lớp: 'slot' (chỗ đỗ) và 'lamp' (đèn).
import './LotMap.css';
import { ROWS, COLS, LANES } from '../../config.js';
import { hasRecentMotion } from '../../logic/lights.js';
import { now } from '../../utils/format.js';
import { isSlotOnline } from '../../store.js';

/**
 * @param {object} o
 * @param {'slot'|'lamp'} o.kind
 * @param {boolean} [o.compact]              bản thu nhỏ cho trang tổng quan
 * @param {(id: string) => void} [o.onSelect]
 */
export function createLotMap({ kind, compact = false, onSelect }) {
  const el = document.createElement('div');
  el.className = 'map' + (compact ? ' compact' : '');

  let h = `<div></div>${COLS.map(c => `<div class="colh">${c}</div>`).join('')}`;
  ROWS.forEach(r => {
    h += `<div class="rowh">${r}</div>` + COLS.map(c => cellHTML(kind, r + c)).join('');
    const li = LANES.findIndex(l => l[0] === r);
    if (li >= 0) {
      h += `<div class="lane" data-lane="${li}" aria-hidden="true">
        <span class="in" title="Lối vào"><i class="ph-bold ph-arrow-fat-right"></i></span>
        ${COLS.map(c => `<span class="spot" data-c="${c}"></span>`).join('')}
      </div>`;
    }
    if (r === LANES[0][1]) h += `<div class="gap"></div>`;
  });
  el.innerHTML = h;

  const cells = [...el.querySelectorAll('.cell')];
  const spots = [...el.querySelectorAll('.spot')].map(sp => ({ sp, lane: +sp.parentElement.dataset.lane, col: +sp.dataset.c }));
  cells.forEach(b => b.addEventListener('click', () => onSelect?.(b.dataset.id)));

  function update(state, selectedId) {
    const t = now();
    cells.forEach(b => {
      const id = b.dataset.id;
      const sel = (!compact && selectedId === id ? ' sel' : '') + (isSlotOnline(id) ? '' : ' stale');
      if (kind === 'slot') {
        const s = state.slots[id];
        b.className = `cell slot ${s.occupied ? 'occ' : 'free'}${s.pending ? ' pending' : ''}${sel}`;
        b.setAttribute('aria-label', `Ô ${id}, ${s.occupied ? 'có xe' : s.pending ? 'xe đang vào' : 'trống'}${isSlotOnline(id) ? '' : ', mất tín hiệu'}`);
      } else {
        const L = state.lights[id];
        b.className = `cell lampc${L.on ? ' on' : ''}${sel}`;
        b.querySelector('.m').textContent = L.mode === 'manual' ? 'TC' : '';
        b.querySelector('.mv').hidden = !hasRecentMotion(L, t);
        b.setAttribute('aria-label', `Đèn ${id}, ${L.on ? 'đang sáng' : 'tắt'}, ${L.mode === 'auto' ? 'tự động' : 'chỉnh tay'}`);
      }
    });
    spots.forEach(({ sp, lane, col }) => {
      const m = state.movers.find(m => m.lane === lane && m.col === col);
      const html = m ? `<i class="ph-fill ph-${m.kind === 'car' ? 'car-simple' : 'person-simple-walk'}"></i>` : '';
      if (sp.innerHTML !== html) sp.innerHTML = html;
    });
  }

  return { el, update };
}

function cellHTML(kind, id) {
  return kind === 'slot'
    ? `<button class="cell slot" data-id="${id}"><span class="cid">${id}</span><i class="ph-fill ph-car-simple car"></i><span class="lbl-free">Trống</span><i class="ph-bold ph-wifi-slash lost"></i></button>`
    : `<button class="cell lampc" data-id="${id}"><span class="cid">${id}</span><i class="ph-fill ph-lightbulb b"></i><span class="m"></span><i class="ph-bold ph-person-simple-walk mv" hidden></i><i class="ph-bold ph-wifi-slash lost"></i></button>`;
}
