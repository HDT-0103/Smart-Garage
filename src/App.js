// Ghép các component thành trang và điều hướng giữa các tab.
// Thêm tab mới: tạo file trong src/views rồi thêm một dòng vào VIEWS.
import { state, subscribe, latest, freeCount, lightsOnCount, isEnvOnline } from './store.js';
import { T, LIVE } from './config.js';
import { createHeader } from './components/Header.js';
import { createTabs } from './components/Tabs.js';
import { createAlertBanner } from './components/AlertBanner.js';
import { createSimBar } from './components/SimBar.js';
import { createOverviewView } from './views/OverviewView.js';
import { createParkingView } from './views/ParkingView.js';
import { createLightsView } from './views/LightsView.js';
import { createSafetyView } from './views/SafetyView.js';
import { createLogView } from './views/LogView.js';
import { createDevicesView } from './views/DevicesView.js';
import { createSettingsView } from './views/SettingsView.js';

// inTabs: false = không hiện trên thanh tab, mở từ header (chip thiết bị, nút bánh răng)
const VIEWS = [
  { id: 'overview', label: 'Tổng quan', icon: 'squares-four', create: createOverviewView },
  { id: 'parking', label: 'Bãi đỗ', icon: 'car-simple', create: createParkingView,
    badge: () => ({ text: `${freeCount()} trống` }) },
  { id: 'lights', label: 'Chiếu sáng', icon: 'lightbulb', create: createLightsView,
    badge: () => ({ text: `${lightsOnCount()} sáng` }) },
  { id: 'safety', label: 'An toàn', icon: 'shield-check', create: createSafetyView, badge: safetyBadge },
  { id: 'log', label: 'Nhật ký', icon: 'list-bullets', create: createLogView },
  { id: 'devices', label: 'Thiết bị', icon: 'cpu', create: createDevicesView, inTabs: false },
  { id: 'settings', label: 'Cài đặt', icon: 'gear-six', create: createSettingsView, inTabs: false },
];

// Nhãn của tab An toàn: lấy tình trạng nghiêm trọng nhất
function safetyBadge(s) {
  if (s.fire.alarm) return { text: 'Đang báo cháy', kind: 'crit' };
  if (!isEnvOnline()) return { text: 'Mất kết nối', kind: 'crit' };
  if (latest('gas') >= T.gasFanOn) return { text: 'Gas cao', kind: 'warn' };
  if (s.fire.suppressed) return { text: 'Đã tắt báo cháy', kind: 'warn' };
  if (s.fan.on) return { text: 'Quạt đang chạy' };
  return null;
}

// Đường dẫn cũ (trước khi gộp tab) vẫn mở đúng chỗ
const ALIASES = { env: 'safety', fire: 'safety', fan: 'safety' };


export function createApp(root) {
  const ctx = { navigate };
  const header = createHeader(ctx);
  const tabs = createTabs(VIEWS, navigate);
  const banner = createAlertBanner(ctx);
  const views = Object.fromEntries(VIEWS.map(v => [v.id, v.create(ctx)]));
  let active = null;

  root.append(header.el, tabs.el, banner.el, ...Object.values(views).map(v => v.el));
  if (!LIVE) root.append(createSimBar().el); // nút mô phỏng chỉ có khi chưa nối backend

  function navigate(id) {
    id = ALIASES[id] ?? id;
    if (!views[id]) id = VIEWS[0].id;
    active = id;
    for (const [vid, v] of Object.entries(views)) v.el.hidden = vid !== id;
    tabs.setActive(id);
    try { history.replaceState(null, '', '#' + id); } catch {}
    render();
  }

  // Chỉ vẽ lại tab đang mở, phần dùng chung (header, tab, dải cảnh báo) luôn cập nhật
  function render() {
    header.update(state, active);
    tabs.update(state);
    banner.update(state);
    views[active].update(state);
  }

  subscribe(render);
  addEventListener('hashchange', () => navigate(location.hash.slice(1)));
  navigate(location.hash.slice(1));
}
