// Panel báo cháy: trạng thái, nút tắt (hỏi PIN), loa, đèn cảnh báo, nút nhấn tại chỗ
import './FirePanel.css';
import { html, $, setText } from '../../utils/dom.js';
import { ui, isEnvOnline, envUpdatedAt } from '../../store.js';
import { fmtTime } from '../../utils/format.js';
import { requestAlarmOff, requestSirenToggle } from '../../components/alarmActions.js';

export function createFirePanel({ navigate }) {
  const el = html(`
    <section class="panel s7">
      <div class="ph-head">
        <div class="ph-ico"><i class="ph ph-fire"></i></div>
        <div><h2>Báo cháy</h2><div class="sub">Đèn, loa và nút nhấn tại chỗ</div></div>
        <div class="right"><button class="link" data-k="history">Lịch sử báo cháy</button></div>
      </div>
      <div class="fire-state" data-k="state">
        <div class="ico"><i class="ph-fill ph-shield-check" data-k="ico"></i></div>
        <div class="txt"><b data-k="title"></b><span data-k="text"></span></div>
        <button class="btn danger lg" data-k="off"><i class="ph ph-bell-slash"></i>Tắt báo cháy</button>
      </div>
      <div class="ctl-row">
        <div><div class="lbl">Loa báo động</div><div class="hint" data-k="sirenHint"></div></div>
        <div class="end"><button class="switch" role="switch" data-k="siren" aria-label="Bật tắt loa"></button></div>
      </div>
      <div class="facts">
        <div class="fact"><div class="k">Đèn cảnh báo</div><div class="v"><span class="beacon" data-k="beacon"></span></div></div>
        <div class="fact"><div class="k">Nút nhấn tại chỗ</div><div class="v" data-k="button"></div></div>
        <div class="fact"><div class="k">Bắt đầu báo lúc</div><div class="v num" data-k="since"></div></div>
        <div class="fact"><div class="k">Giám sát tự động</div><div class="v" data-k="watch"></div></div>
      </div>
    </section>`);

  const k = name => $(`[data-k="${name}"]`, el);
  k('off').addEventListener('click', requestAlarmOff);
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

    k('siren').setAttribute('aria-checked', f.sirenEnabled);
    k('siren').disabled = !online;
    setText(k('sirenHint'), f.alarm && f.sirenEnabled ? 'Loa đang kêu' : f.alarm ? 'Đã tắt tiếng, đèn vẫn nháy'
      : f.sirenEnabled ? 'Sẵn sàng, sẽ kêu khi có cháy' : 'Đã tắt, sẽ không kêu');
    setText(k('beacon'), f.alarm ? 'Đang nháy' : 'Tắt');
    k('beacon').className = 'beacon' + (f.alarm ? ' on' : '');
    setText(k('button'), f.buttonPressed ? 'Đã nhấn' : 'Chưa nhấn');
    setText(k('since'), f.since ? fmtTime(f.since) : '--');
    setText(k('watch'), f.suppressed ? 'Tạm dừng' : 'Đang hoạt động');
  }

  return { el, update };
}
