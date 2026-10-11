// Điểm khởi động
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@phosphor-icons/web/regular';
import '@phosphor-icons/web/bold';
import '@phosphor-icons/web/fill';
import './styles/tokens.css';
import './styles/base.css';

import { loadSettings } from './settings.js';
import { createApp } from './App.js';
import { addLog } from './logic/log.js';
import { startSimulator } from './services/simulator.js';
import { startAlerts } from './services/alerts.js';

// Nạp ngưỡng và tuỳ chọn đã lưu trước mọi thứ khác
loadSettings();

// Mô phỏng phải chạy trước để có dữ liệu ban đầu cho biểu đồ.
// Khi nối ESP32 thật: thay dòng này bằng code kết nối MQTT / Firebase (xem services/device.js).
startSimulator();

createApp(document.getElementById('app'));
startAlerts();
addLog('sys', 'good', 'plugs-connected', 'Hệ thống khởi động, đang chạy dữ liệu mô phỏng');
