import './Header.css';
import { html, $, setHTML } from '../utils/dom.js';
import { fmtTime, fmtDate } from '../utils/format.js';
import { offlineDevices, knownDevices, notify } from '../store.js';
import { prefs, saveSettings } from '../settings.js';
import { currentUser, logout } from '../services/auth.js';

const THEME_KEY = 'garage-theme';

export function createHeader({ navigate }) {
  const el = html(`
    <header class="top">
      <div class="brand">
        <div class="mark"><i class="ph-bold ph-garage"></i></div>
        <div><h1>Hầm xe <em>thông minh</em></h1><p>Tầng hầm B1 · 2 chỗ đỗ</p></div>
      </div>
      <span class="chip source"></span>
      <button class="chip dev" title="Xem trạng thái thiết bị"></button>
      <span class="clock num"></span>
      <button class="icon-btn sound"></button>
      <button class="icon-btn settings" aria-label="Cài đặt" title="Cài đặt"><i class="ph ph-gear-six"></i></button>
      <button class="icon-btn theme" aria-label="Đổi giao diện sáng/tối"><i class="ph ph-moon"></i></button>
    </header>`);

  // Tài khoản đang đăng nhập (chỉ có khi chạy với backend thật)
  const user = currentUser();
  if (user) {
    const acc = html(`
      <div class="acct">
        <span class="chip acct-who" title="${user.phone}"><i class="ph ph-user-circle"></i><span></span></span>
        <button class="icon-btn logout" aria-label="Đăng xuất" title="Đăng xuất"><i class="ph ph-sign-out"></i></button>
      </div>`);
    $('.acct-who span', acc).textContent = user.email;
    $('.logout', acc).addEventListener('click', () => { if (confirm('Đăng xuất khỏi bảng điều khiển?')) logout(); });
    el.append(acc);
  }

  // Đồng hồ
  const clock = $('.clock', el);
  const tick = () => { clock.textContent = `${fmtTime(Date.now())} · ${fmtDate(Date.now())}`; };
  tick();
  setInterval(tick, 1000);

  // Nguồn dữ liệu: mô phỏng hoặc backend thật
  const source = $('.source', el);

  // Trạng thái thiết bị
  const dev = $('.dev', el);
  dev.addEventListener('click', () => navigate('devices'));

  const settings = $('.settings', el);
  settings.addEventListener('click', () => navigate('settings'));

  // Còi trên trình duyệt khi báo cháy
  const sound = $('.sound', el);
  sound.addEventListener('click', () => { saveSettings({ sound: !prefs.sound }); notify(); });

  // Sáng / tối: mặc định giao diện tối (xanh than), nút bấm chuyển sang sáng và được nhớ lại
  const root = document.documentElement;
  const isDark = () => root.dataset.theme !== 'light';
  const icon = $('.theme i', el);
  const syncIcon = () => { icon.className = isDark() ? 'ph ph-sun' : 'ph ph-moon'; };
  $('.theme', el).addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, root.dataset.theme); } catch {}
    syncIcon();
  });
  syncIcon();

  // active: id tab đang mở, để tô sáng nút tương ứng trên header
  function update(state, active) {
    dev.classList.toggle('active', active === 'devices');
    settings.classList.toggle('active', active === 'settings');
    const link = state.link;
    const src = !link.live ? { icon: 'flask', text: 'Dữ liệu mô phỏng', tip: 'Đang chạy dữ liệu giả lập, chưa nối phần cứng' }
      : !link.connected ? { icon: 'plugs', text: 'Mất kết nối backend', tip: `Không kết nối được ${link.url}`, bad: true }
      : !link.broker ? { icon: 'plugs', text: 'Backend chưa nối MQTT', tip: `Backend ${link.url} chưa kết nối MQTT broker`, bad: true }
      : { icon: 'plugs-connected', text: 'Dữ liệu thật', tip: `Đang nhận dữ liệu qua backend ${link.url}` };
    source.classList.toggle('bad', !!src.bad);
    source.title = src.tip;
    setHTML(source, `<i class="ph ph-${src.icon}"></i> ${src.text}`);

    const total = knownDevices().length, off = offlineDevices().length;
    dev.classList.toggle('bad', off > 0 || total === 0);
    setHTML(dev, total === 0 ? '<i class="ph-bold ph-wifi-slash"></i>Chưa có ESP32 kết nối'
      : off ? `<i class="ph-bold ph-wifi-slash"></i>${off} thiết bị mất kết nối`
      : `<i class="ph-bold ph-wifi-high"></i>${total}/${total} thiết bị online`);
    setHTML(sound, `<i class="ph ph-${prefs.sound ? 'speaker-high' : 'speaker-slash'}"></i>`);
    sound.setAttribute('aria-label', prefs.sound ? 'Tắt âm thanh báo cháy trên trình duyệt' : 'Bật âm thanh báo cháy trên trình duyệt');
    sound.title = prefs.sound ? 'Âm thanh báo cháy: bật' : 'Âm thanh báo cháy: tắt';
  }

  return { el, update };
}
