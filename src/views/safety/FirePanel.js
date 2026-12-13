// Panel báo cháy: trạng thái, nút tắt (hỏi PIN), loa, đèn cảnh báo
import './FirePanel.css';
import { html, $, setText } from '../../utils/dom.js';
import { ui, isEnvOnline, envUpdatedAt } from '../../store.js';
import { fmtTime } from '../../utils/format.js';
import { requestAlarmOff, requestSirenToggle } from '../../components/alarmActions.js';

export function createFirePanel({ navigate }) {
  const el = html(`
    <section class="panel s7 fire-panel">
      <div class="ph-head">
        <div class="ph-ico"><i class="ph ph-fire"></i></div>
        <div><h2>Báo cháy</h2><div class="sub">Đèn và còi cảnh báo</div></div>
        <div class="right"><button class="link" data-k="history">Lịch sử báo cháy</button></div>
      </div>
      <div class="fire-state" data-k="state">
        <div class="ico"><i class="ph-fill ph-shield-check" data-k="ico"></i></div>
        <div class="txt"><b data-k="title"></b><span data-k="text"></span><span class="elapsed num" data-k="elapsed" hidden></span></div>
        <button class="btn danger lg hold-btn" data-k="off"><i class="hold-fill"></i><i class="ph ph-bell-slash"></i><span>Giữ để tắt báo cháy</span></button>
      </div>
      <div class="ctl-row">
        <div><div class="lbl">Loa báo động</div><div class="hint" data-k="sirenHint"></div></div>
        <div class="end"><button class="switch" role="switch" data-k="siren" aria-label="Bật tắt loa"></button></div>
      </div>
      <div class="facts">
        <div class="fact"><div class="k">Đèn cảnh báo</div><div class="v"><span class="beacon" data-k="beacon"></span></div></div>
        <div class="fact"><div class="k">Bắt đầu báo lúc</div><div class="v num" data-k="since"></div></div>
        <div class="fact"><div class="k">Giám sát tự động</div><div class="v" data-k="watch"></div></div>
      </div>
    </section>`);

  const k = name => $(`[data-k="${name}"]`, el);
  // Nút tắt báo cháy: phải giữ 1 giây để tránh bấm nhầm (bàn phím: Enter/Space vẫn bấm thẳng)
  const off = k('off');
  let holdTimer = 0;
  const cancelHold = () => { clearTimeout(holdTimer); off.classList.remove('holding'); };
  off.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    off.classList.add('holding');
    holdTimer = setTimeout(() => { cancelHold(); requestAlarmOff(); }, 1000);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => off.addEventListener(ev, cancelHold));
  off.addEventListener('click', e => { if (e.detail === 0) requestAlarmOff(); });

  // Đồng hồ đếm thời gian từ lúc báo cháy
  let alarmSince = null;
  const tick = () => {
    const node = k('elapsed');
    node.hidden = !alarmSince;
    if (!alarmSince) return;
    const s = Math.max(0, Math.floor((Date.now() - alarmSince) / 1000));
    node.textContent = `Đã báo ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  setInterval(tick, 1000);
  k('siren').addEventListener('click', requestSirenToggle);
  k('history').addEventListener('click', () => { ui.logFilter = 'fire'; navigate('log'); });

  function update(state) {
    const f = state.fire, online = isEnvOnline();
    const lost = !f.alarm && !online;
    k('state').className = 'fire-state' + (f.alarm || lost ? ' alarm' : f.suppressed ? ' muted' : '') + (lost ? ' lost' : '');
    k('ico').className = 'ph-fill ' + (f.alarm ? 'ph-fire' : lost ? 'ph-wifi-slash' : f.suppressed ? 'ph-bell-slash' : 'ph-shield-check');
    setText(k('title'), f.alarm ? 'Đang báo cháy' : lost ? 'Không xác định' : f.suppressed ? 'Đã tắt báo cháy' : 'An toàn');
    setText(k('text'), f.alarm ? f.cause
      : lost ? `Mất kết nối ESP32 trung tâm từ ${fmtTime(envUpdatedAt())}. Không thể biết trong hầm có cháy hay không, cần kiểm tra thiết bị.`
      : f.suppressed ? 'Chỉ số vẫn cao. Hệ thống sẽ báo lại nếu chỉ số về an toàn rồi vượt ngưỡng lần nữa.'
      : 'Chưa phát hiện cháy hay rò khí');
    k('off').hidden = !f.alarm;
    el.classList.toggle('alarm', f.alarm);
    alarmSince = f.alarm ? f.since ?? Date.now() : null;
    tick();

    k('siren').setAttribute('aria-checked', f.sirenEnabled);
    k('siren').disabled = !online;
    setText(k('sirenHint'), f.alarm && f.sirenEnabled ? 'Loa đang kêu' : f.alarm ? 'Đã tắt tiếng, đèn vẫn nháy'
      : f.sirenEnabled ? 'Sẵn sàng, sẽ kêu khi có cháy' : 'Đã tắt, sẽ không kêu');
    setText(k('beacon'), f.alarm ? 'Đang nháy' : 'Tắt');
    k('beacon').className = 'beacon' + (f.alarm ? ' on' : '');
    setText(k('since'), f.since ? fmtTime(f.since) : '--');
    setText(k('watch'), f.suppressed ? 'Tạm dừng' : 'Đang hoạt động');
  }

  return { el, update };
}
