// Lịch sử thao tác: tài khoản nào đã điều khiển gì, đổi ngưỡng nào, đăng nhập lúc nào.
// Đọc từ backend GET /api/history/audit (bảng events trên Supabase, có user_id). Chỉ có khi chạy với backend thật.
import './AuditPanel.css';
import { html, $, setHTML } from '../utils/dom.js';
import { fmtTime, fmtDate } from '../utils/format.js';
import { api, currentUser } from '../services/auth.js';

const REFRESH_MS = 10000;

const CONFIG_LABELS = {
  gasFanOn: 'MQ-2 bật quạt', gasFanOff: 'MQ-2 tắt quạt', gasFire: 'MQ-2 báo cháy',
  airFanOn: 'MQ-135 bật quạt', airFanOff: 'MQ-135 tắt quạt', tempFire: 'Nhiệt độ báo cháy', lightHoldMs: 'Giữ đèn sáng',
};
const fmtConfig = (k, v) => (v == null ? '?' : k === 'lightHoldMs' ? `${v / 1000} s` : k === 'tempFire' ? `${v} °C` : v);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mode = m => (m === 'auto' ? 'tự động' : 'thủ công');

/** Mô tả một thao tác: { icon, text, kind } */
function describe(e) {
  const d = e.data ?? {};
  if (e.feature === 'auth') {
    if (e.action === 'register') return { icon: 'user-plus', text: 'Đăng ký tài khoản' };
    if (e.action === 'login') return { icon: 'sign-in', text: `Đăng nhập bằng ${d.by === 'phone' ? 'số điện thoại' : 'email'}` };
    if (e.action === 'logout') return { icon: 'sign-out', text: 'Đăng xuất' };
    if (e.action === 'login_failed') {
      const why = d.reason === 'locked' ? 'đang bị khoá do sai nhiều lần' : d.reason === 'no_account' ? 'tài khoản không tồn tại' : 'sai mật khẩu';
      return { icon: 'warning', text: `Đăng nhập thất bại (${why}): ${esc(d.identifier)}`, kind: 'warn' };
    }
  }
  if (e.feature === 'fan') {
    if ('on' in d) return { icon: 'fan', text: d.on ? 'Bật quạt hút (thủ công)' : 'Tắt quạt hút' };
    if ('mode' in d) return { icon: 'fan', text: `Chuyển quạt sang ${mode(d.mode)}` };
  }
  if (e.feature === 'fire') {
    if (d.alarm === false) return { icon: 'fire-extinguisher', text: 'Tắt báo cháy', kind: 'crit' };
    if ('siren' in d) return { icon: d.siren ? 'speaker-high' : 'speaker-slash', text: d.siren ? 'Bật còi báo cháy' : 'Tắt còi báo cháy', kind: d.siren ? '' : 'warn' };
  }
  if (e.feature === 'lighting') {
    const who = e.target === 'all' ? 'tất cả đèn' : `đèn ${esc(e.target)}`;
    if (d.mode === 'auto') return { icon: 'lightbulb', text: `Chuyển ${who} sang tự động` };
    if ('on' in d) return { icon: 'lightbulb', text: `${d.on ? 'Bật' : 'Tắt'} ${who} (thủ công)` };
    if (d.mode) return { icon: 'lightbulb', text: `Chuyển ${who} sang ${mode(d.mode)}` };
  }
  if (e.feature === 'notify') {
    const fail = d.ok === false ? ` · thất bại: ${esc(d.error)}` : '';
    if (d.report) return { icon: 'envelope-simple', text: `Gửi báo cáo ngay tới ${d.recipients} email${fail}`, kind: d.ok === false ? 'warn' : '' };
  }
  if (e.feature === 'config') {
    const ch = Object.entries(d.changes ?? {});
    if (!ch.length) return { icon: 'sliders-horizontal', text: 'Lưu ngưỡng (không thay đổi giá trị)' };
    return {
      icon: 'sliders-horizontal', kind: 'warn',
      text: `Đổi ngưỡng: ${ch.map(([k, v]) => `${CONFIG_LABELS[k] ?? k} <b class="num">${fmtConfig(k, v.from)} → ${fmtConfig(k, v.to)}</b>`).join(', ')}`,
    };
  }
  return { icon: 'dot', text: `${esc(e.feature)} · ${esc(e.action)}` };
}

export function createAuditPanel() {
  const el = html(`
    <section class="panel audit">
      <div class="ph-head">
        <div class="ph-ico"><i class="ph ph-user-list"></i></div>
        <div><h2>Lịch sử thao tác</h2><div class="sub">Tài khoản nào đã điều khiển, đổi ngưỡng, đăng nhập · lưu trên Supabase</div></div>
        <div class="right audit-tools">
          <select class="audit-user" aria-label="Lọc theo tài khoản"><option value="">Tất cả tài khoản</option></select>
          <button type="button" class="icon-btn audit-refresh" aria-label="Tải lại" title="Tải lại"><i class="ph ph-arrows-clockwise"></i></button>
        </div>
      </div>
      <div class="audit-list" aria-live="polite"><p class="audit-empty">Đang tải...</p></div>
    </section>`);

  const list = $('.audit-list', el), select = $('.audit-user', el), refresh = $('.audit-refresh', el);
  const me = currentUser();
  let loading = false, lastLoad = 0, usersKey = '';

  async function load() {
    if (loading) return;
    loading = true;
    refresh.classList.add('spin');
    const q = select.value ? `&user=${encodeURIComponent(select.value)}` : '';
    const res = await api(`/api/history/audit?limit=150${q}`);
    loading = false;
    lastLoad = Date.now();
    refresh.classList.remove('spin');

    if (!res.ok) { setHTML(list, `<p class="audit-empty err">${esc(res.data.error ?? 'Không tải được lịch sử')}</p>`); return; }
    const { items, users } = res.data;

    // Cập nhật danh sách tài khoản trong bộ lọc
    const key = users.map(u => u.id).join(',');
    if (key !== usersKey) {
      usersKey = key;
      const cur = select.value;
      select.innerHTML = '<option value="">Tất cả tài khoản</option>' +
        users.map(u => `<option value="${u.id}">${esc(u.email)}${u.id === me?.id ? ' (bạn)' : ''}</option>`).join('');
      select.value = cur;
    }

    if (!items.length) { setHTML(list, '<p class="audit-empty">Chưa có thao tác nào</p>'); return; }
    let lastDay = '';
    setHTML(list, items.map(e => {
      const { icon, text, kind = '' } = describe(e);
      const day = fmtDate(e.t);
      const sep = day !== lastDay ? `<div class="audit-day">${day === fmtDate(Date.now()) ? 'Hôm nay' : day}</div>` : '';
      lastDay = day;
      const who = e.email
        ? `<span class="who${e.user_id === me?.id ? ' me' : ''}" title="${esc(e.phone ?? '')}"><i class="ph ph-user-circle"></i>${esc(e.email)}</span>`
        : `<span class="who none"><i class="ph ph-question"></i>${e.feature === 'auth' ? 'Không rõ tài khoản' : 'Trước khi có đăng nhập'}</span>`;
      return `${sep}<div class="audit-row ${kind}">
          <span class="a-ico"><i class="ph ph-${icon}"></i></span>
          <div class="a-main"><div class="a-text">${text}</div>${who}</div>
          <time class="num">${fmtTime(e.t)}</time>
        </div>`;
    }).join(''));
  }

  select.addEventListener('change', load);
  // Vừa gửi lệnh: tải lại sau 1 giây để thấy ngay dòng mới
  addEventListener('garage:command', () => setTimeout(() => { if (!el.closest('[hidden]')) load(); }, 1000));
  refresh.addEventListener('click', load);

  // Gọi mỗi giây theo store; chỉ tải lại khi tab đang mở và đã quá REFRESH_MS
  function update() {
    if (el.closest('[hidden]') || !el.isConnected) return;
    if (Date.now() - lastLoad > REFRESH_MS) load();
  }

  return { el, update, load };
}
