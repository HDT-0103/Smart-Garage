// Khối "Báo cáo qua email" trong tab Cài đặt (chỉ khi đã đăng nhập, chạy với backend thật):
//   - Trạng thái: Gmail đã cấu hình chưa, giờ gửi báo cáo
//   - Gửi báo cáo ngay tới email của mọi tài khoản
import './NotifyPanel.css';
import { html, $ } from '../utils/dom.js';
import { api } from '../services/auth.js';

export function createNotifyPanel() {
  const el = html(`
    <section class="panel notify-panel">
      <div class="ph-head">
        <div class="ph-ico"><i class="ph ph-envelope-simple"></i></div>
        <div><h2>Báo cáo qua email</h2><div class="sub">Gửi tới email của mọi tài khoản đã đăng ký</div></div>
      </div>
      <div class="ctl-row first">
        <div>
          <div class="lbl">Báo cáo hằng ngày <span class="np-badge" data-k="email">...</span></div>
          <div class="hint" data-k="reportHint">Email tổng kết 24 giờ qua</div>
        </div>
        <div class="end"><button class="btn sm primary" data-k="report"><i class="ph ph-envelope-simple"></i>Gửi báo cáo ngay</button></div>
      </div>
      <p class="np-msg" role="status"></p>
    </section>`);

  const k = n => $(`[data-k="${n}"]`, el);
  const msg = $('.np-msg', el);
  const show = (text, kind = '') => { msg.textContent = text; msg.className = `np-msg ${kind}`; };
  const badge = (node, on, offText) => {
    node.textContent = on ? 'Đã bật' : offText;
    node.classList.toggle('on', on);
  };

  async function loadStatus() {
    const r = await api('/api/notify/status');
    if (!r.ok) { show(r.data.error ?? 'Không đọc được trạng thái thông báo', 'err'); return; }
    badge(k('email'), r.data.email, 'Chưa cấu hình Gmail');
    k('reportHint').textContent = `Email tổng kết 24 giờ qua, tự gửi lúc ${r.data.reportTime} mỗi ngày`;
  }

  // Bấm nút: khoá nút trong lúc gửi, hiện kết quả bên dưới
  async function run(btn, path, ok) {
    btn.disabled = true;
    btn.classList.add('busy');
    show('Đang gửi...');
    const r = await api(path, { method: 'POST' });
    btn.disabled = false;
    btn.classList.remove('busy');
    if (r.ok) {
      show(ok(r.data), 'good');
      dispatchEvent(new CustomEvent('garage:command', { detail: { path } })); // nhật ký thao tác tải lại
    } else show(r.data.error ?? 'Gửi thất bại', 'err');
  }

  k('report').addEventListener('click', e => {
    if (!confirm('Gửi báo cáo 24 giờ qua tới email của TẤT CẢ tài khoản ngay bây giờ?')) return;
    run(e.currentTarget, '/api/notify/report', d => `Đã gửi báo cáo tới ${d.recipients} email.`);
  });

  loadStatus();
  return { el };
}
