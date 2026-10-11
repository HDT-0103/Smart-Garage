import { html, $ } from '../utils/dom.js';
import { state as store, ui } from '../store.js';
import { bindSegment } from '../components/ui/controls.js';
import { createLogList } from '../components/ui/LogList.js';

const FILTERS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'fire', label: 'Báo cháy' },
  { value: 'park', label: 'Bãi đỗ' },
  { value: 'light', label: 'Đèn' },
  { value: 'fan', label: 'Quạt' },
  { value: 'device', label: 'Thiết bị' },
];

export function createLogView() {
  const el = html(`
    <section class="view">
      <section class="panel">
        <div class="ph-head">
          <div class="ph-ico"><i class="ph ph-list-bullets"></i></div>
          <div><h2>Nhật ký sự kiện</h2><div class="sub">Mới nhất ở trên</div></div>
          <div class="right"><div class="seg" role="group" aria-label="Lọc nhật ký">
            ${FILTERS.map(f => `<button data-value="${f.value}">${f.label}</button>`).join('')}
          </div></div>
        </div>
      </section>
    </section>`);

  const list = createLogList({ scroll: true, empty: 'Không có sự kiện nào thuộc mục này' });
  $('.panel', el).append(list.el);

  // Bộ lọc nằm trong ui để tab khác có thể mở sẵn một mục (ví dụ "Lịch sử báo cháy")
  let applied = null;
  const apply = v => {
    applied = ui.logFilter = v;
    list.setFilter(e => v === 'all' || e.cat === v);
    setFilter(v);
  };
  const setFilter = bindSegment($('.seg', el), v => { apply(v); list.update(store); });

  function update(state) {
    if (ui.logFilter !== applied) apply(ui.logFilter);
    list.update(state);
  }

  return { el, update };
}
