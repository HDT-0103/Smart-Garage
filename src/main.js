// Điểm khởi động
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@phosphor-icons/web/regular';
import '@phosphor-icons/web/bold';
import '@phosphor-icons/web/fill';
import './styles/tokens.css';
import './styles/base.css';

import { loadSettings } from './settings.js';
import { createApp } from './App.js';
import { addLog } from './logic/log.js';
import { LIVE, BACKEND_URL } from './config.js';
import { startSimulator } from './services/simulator.js';
import { connectBackend } from './services/backend.js';
import { startAlerts } from './services/alerts.js';
import { checkSession } from './services/auth.js';
import { createAuthView } from './views/AuthView.js';
import { createChatBot } from './components/ChatBot.js';

// Nạp ngưỡng và tuỳ chọn đã lưu trước mọi thứ khác
loadSettings();

const root = document.getElementById('app');

function startDashboard() {
  root.replaceChildren();
  // Nguồn dữ liệu: backend thật nếu có địa chỉ (xem src/config.js), không thì mô phỏng.
  // Mô phỏng phải chạy trước để có dữ liệu ban đầu cho biểu đồ.
  if (LIVE) connectBackend();
  else startSimulator();

  createApp(root);
  startAlerts();
  document.body.append(createChatBot().el);
  addLog('sys', 'good', 'plugs-connected', LIVE
    ? `Hệ thống khởi động, đang kết nối backend ${BACKEND_URL}`
    : 'Hệ thống khởi động, đang chạy dữ liệu mô phỏng');
}

// Chạy với backend thật thì phải đăng nhập trước. Chế độ mô phỏng (không có backend) vào thẳng.
if (!LIVE) startDashboard();
else checkSession().then(ok => {
  if (ok) startDashboard();
  else root.append(createAuthView({ onDone: startDashboard }).el);
});

// Viền thẻ sáng theo vị trí con trỏ
addEventListener('pointermove', e => {
  const p = e.target.closest?.('.panel');
  if (!p) return;
  const r = p.getBoundingClientRect();
  p.style.setProperty('--mx', `${e.clientX - r.left}px`);
  p.style.setProperty('--my', `${e.clientY - r.top}px`);
}, { passive: true });
