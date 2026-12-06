// Dải cảnh báo hiện ở mọi tab. Thứ tự ưu tiên: báo cháy > mất kết nối > gas cao.
import './AlertBanner.css';
import { html, $, setText } from '../utils/dom.js';
import { latest, offlineDevices, envUpdatedAt } from '../store.js';
import { T } from '../config.js';
import { fmtTime } from '../utils/format.js';
import { requestAlarmOff, requestSirenToggle } from './alarmActions.js';

export function createAlertBanner({ navigate }) {
  const el = html(`
    <div class="banner" role="alert">
      <i class="ph-fill ph-fire ico"></i>
      <div><b class="title"></b><br><span class="text"></span></div>
      <div class="acts">
        <button class="btn mute"><i class="ph ph-speaker-slash"></i>Tắt loa</button>
        <button class="btn danger off"><i class="ph ph-bell-slash"></i>Tắt báo cháy</button>
        <button class="btn devices"><i class="ph ph-cpu"></i>Xem thiết bị</button>
      </div>
    </div>`);
  const ico = $('.ico', el), title = $('.title', el), text = $('.text', el);
  const mute = $('.mute', el), off = $('.off', el), devices = $('.devices', el);
  mute.addEventListener('click', requestSirenToggle);
  off.addEventListener('click', requestAlarmOff);
  devices.addEventListener('click', () => navigate('devices'));

  const show = (kind, icon, t, msg, buttons) => {
    el.className = `banner show ${kind}`;
    ico.className = `ph-fill ph-${icon} ico`;
    setText(title, t);
    setText(text, msg);
    mute.hidden = !buttons.includes('mute');
    off.hidden = !buttons.includes('off');
    devices.hidden = !buttons.includes('devices');
  };

  function update(state) {
    const f = state.fire, gas = latest('gas'), offline = offlineDevices();
    if (f.alarm) {
      show('', 'fire', 'Đang báo cháy', `${f.cause}. Kiểm tra hầm và sơ tán nếu cần.`, f.sirenEnabled ? ['mute', 'off'] : ['off']);
    } else if (offline.length) {
      const mainDown = offline.some(d => d.id === 'main');
      show('crit', 'wifi-slash', `Mất kết nối ${offline.map(d => d.name).join(', ')}`,
        mainDown ? `Không nhận được dữ liệu môi trường và báo cháy từ ${fmtTime(envUpdatedAt())}. Trạng thái an toàn hiện không xác định.`
          : 'Các ô đỗ và đèn thuộc khu này đang hiện trạng thái cuối cùng đã biết.',
        ['devices']);
    } else if (gas >= T.gasFanOn) {
      show('warn', 'warning', 'Khí gas cao', `MQ-2 đang ở ${gas}, quạt hút ${state.fan.on ? 'đang chạy' : 'chưa bật'}.`, []);
    } else {
      el.className = 'banner';
    }
  }

  return { el, update };
}
