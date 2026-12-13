import './LogView.css';
import { html, $, setHTML } from '../utils/dom.js';
import { state as store, ui } from '../store.js';
import { bindSegment } from '../components/ui/controls.js';
import { createLogList } from '../components/ui/LogList.js';
import { createAuditPanel } from '../components/AuditPanel.js';
import { currentUser } from '../services/auth.js';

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
      <section class="panel log-stats">
        <div class="ph-head">
          <div class="ph-ico"><i class="ph ph-chart-bar"></i></div>
          <div><h2>Hoạt động 30 phút qua</h2><div class="sub">Mỗi cột là 2 phút · cao hơn là nhiều sự kiện hơn</div></div>
          <div class="right ls-sum" data-k="sum"></div>
        </div>
        <div class="bars" data-k="bars"></div>
        <div class="axis-x"><span>30 phút trước</span><span>15 phút</span><span>Bây giờ</span></div>
      </section>
      <section class="panel log-main">
        <div class="ph-head">
          <div class="ph-ico"><i class="ph ph-list-bullets"></i></div>
          <div><h2>Nhật ký sự kiện</h2><div class="sub">Mới nhất ở trên</div></div>
          <div class="right"><div class="seg chips" role="group" aria-label="Lọc nhật ký">
            ${FILTERS.map(f => `<button data-value="${f.value}">${f.label}<span class="n num" data-n="${f.value}">0</span></button>`).join('')}
          </div></div>
        </div>
      </section>
    </section>`);

  const list = createLogList({ scroll: true, timeline: true, empty: 'Không có sự kiện nào thuộc mục này' });
  $('.log-main', el).append(list.el);

  // Lịch sử thao tác theo tài khoản: chỉ khi đã đăng nhập (chạy với backend thật)
  const audit = currentUser() ? createAuditPanel() : null;
  if (audit) el.append(audit.el);

  // Bộ lọc nằm trong ui để tab khác có thể mở sẵn một mục (ví dụ "Lịch sử báo cháy")
  let applied = null;
  const apply = v => {
    applied = ui.logFilter = v;
    list.setFilter(e => v === 'all' || e.cat === v);
    setFilter(v);
  };
  const setFilter = bindSegment($('.seg', el), v => { apply(v); list.update(store); });

  const BUCKET = 2 * 60e3, NB = 15;
  function update(state) {
    if (ui.logFilter !== applied) apply(ui.logFilter);
    list.update(state);
    audit?.update();

    // Đếm theo nhóm cho các nút lọc
    FILTERS.forEach(f => {
      const n = f.value === 'all' ? state.log.length : state.log.filter(e => e.cat === f.value).length;
      const node = $(`[data-n="${f.value}"]`, el);
      if (node.textContent !== String(n)) node.textContent = n;
    });

    // Biểu đồ cột: số sự kiện mỗi 2 phút, tô theo mức nghiêm trọng
    const t = Date.now(), b = Array.from({ length: NB }, () => ({ crit: 0, warn: 0, other: 0 }));
    for (const e of state.log) {
      const i = NB - 1 - Math.floor((t - e.t) / BUCKET);
      if (i < 0) break;
      b[i][e.kind === 'crit' ? 'crit' : e.kind === 'warn' ? 'warn' : 'other']++;
    }
    const max = Math.max(3, ...b.map(x => x.crit + x.warn + x.other));
    setHTML($('[data-k="bars"]', el), b.map((x, i) => {
      const n = x.crit + x.warn + x.other, ago = (NB - 1 - i) * 2;
      const seg = (k, v) => v ? `<i class="${k}" style="flex:${v}"></i>` : '';
      return `<div class="bar" title="${n} sự kiện · ${ago ? `${ago}-${ago + 2} phút trước` : '2 phút gần nhất'}"><div class="fillb" style="height:${(n / max) * 100}%">${seg('crit', x.crit)}${seg('warn', x.warn)}${seg('other', x.other)}</div></div>`;
    }).join(''));
    const recent = b.reduce((s, x) => s + x.crit + x.warn + x.other, 0), crit = b.reduce((s, x) => s + x.crit, 0);
    setHTML($('[data-k="sum"]', el), `<b class="num">${recent}</b><span>sự kiện</span>${crit ? `<em class="num">${crit} nghiêm trọng</em>` : ''}`);
  }

  return { el, update };
}
