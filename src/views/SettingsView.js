import './SettingsView.css';
import { html, $, setText, setHTML } from '../utils/dom.js';
import { notify, latest } from '../store.js';
import { T } from '../config.js';
import { fmtTime } from '../utils/format.js';
import { prefs, saveSettings, resetThresholds, validateThresholds, DEFAULTS } from '../settings.js';
import { sendCommand } from '../services/device.js';
import { addLog } from '../logic/log.js';
import { notifyPermission, requestNotifyPermission, playTestSound } from '../services/alerts.js';
import { createNotifyPanel } from '../components/NotifyPanel.js';
import { currentUser } from '../services/auth.js';

// Các ô nhập ngưỡng, chia nhóm. scale: hệ số đổi giữa giá trị hiển thị và giá trị lưu.
const GROUPS = [
  { title: 'Khí gas (MQ-2)', icon: 'cloud-warning', bars: ['gas'], fields: [
    { key: 'gasFanOn', label: 'Bật quạt từ', unit: 'ADC' },
    { key: 'gasFanOff', label: 'Tắt quạt khi bằng hoặc dưới', unit: 'ADC' },
    { key: 'gasFire', label: 'Báo cháy từ', unit: 'ADC' },
  ]},
  { title: 'Không khí (MQ-135)', icon: 'wind', bars: ['air'], fields: [
    { key: 'airFanOn', label: 'Bật quạt từ', unit: 'ADC' },
    { key: 'airFanOff', label: 'Tắt quạt khi bằng hoặc dưới', unit: 'ADC' },
  ]},
  { title: 'Nhiệt độ và độ ẩm', icon: 'thermometer', bars: ['temp', 'hum'], fields: [
    { key: 'tempWarn', label: 'Cảnh báo nhiệt độ từ', unit: '°C' },
    { key: 'tempFire', label: 'Báo cháy từ', unit: '°C' },
    { key: 'humLow', label: 'Độ ẩm dễ chịu từ', unit: '%' },
    { key: 'humHigh', label: 'Độ ẩm dễ chịu đến', unit: '%' },
  ]},
  { title: 'Chiếu sáng', icon: 'lightbulb', fields: [
    { key: 'lightHoldMs', label: 'Đèn tự tắt sau khi hết chuyển động', unit: 'giây', scale: 1000 },
  ]},
];
const FIELDS = GROUPS.flatMap(g => g.fields);

// Thanh vùng màu: cách ngưỡng (đang nhập) chia thang đo, vạch trắng là số đo hiện tại
const BARS = {
  gas: { label: 'MQ-2', unit: 'ADC', max: 4095, zones: v => [[v.gasFanOff, 'good'], [v.gasFanOn, 'mid'], [v.gasFire, 'warn'], [4095, 'crit']] },
  air: { label: 'MQ-135', unit: 'ADC', max: 4095, zones: v => [[v.airFanOff, 'good'], [v.airFanOn, 'mid'], [4095, 'warn']] },
  temp: { label: 'Nhiệt độ', unit: '°C', max: 80, dec: 1, zones: v => [[v.tempWarn, 'good'], [v.tempFire, 'warn'], [80, 'crit']] },
  hum: { label: 'Độ ẩm', unit: '%', max: 100, zones: v => [[v.humLow, 'warn'], [v.humHigh, 'good'], [100, 'warn']] },
};

const fieldHTML = (id, label, unit, extra = '') => `
  <div class="field" data-field="${id}">
    <label for="set-${id}">${label}</label>
    <div class="inp"><input id="set-${id}" ${extra}>${unit ? `<span class="unit">${unit}</span>` : ''}</div>
    <p class="err" role="alert"></p>
  </div>`;

export function createSettingsView() {
  const el = html(`
    <section class="view">
      <div class="grid">
        <section class="panel s7">
          <div class="ph-head">
            <div class="ph-ico"><i class="ph ph-sliders-horizontal"></i></div>
            <div><h2>Ngưỡng cảnh báo</h2><div class="sub">Áp dụng ngay sau khi lưu và gửi xuống thiết bị</div></div>
          </div>
          <form class="thresholds" novalidate>
            ${GROUPS.map(g => `
              <fieldset class="set-group">
                <legend><i class="ph ph-${g.icon}"></i>${g.title}</legend>
                ${(g.bars ?? []).map(b => `<div class="zbar" data-bar="${b}"></div>`).join('')}
                <div class="set-fields">
                  ${g.fields.map(f => fieldHTML(f.key, f.label, f.unit, 'type="number" inputmode="decimal" step="any"')).join('')}
                </div>
              </fieldset>`).join('')}
            <div class="set-actions">
              <button type="submit" class="btn primary"><i class="ph ph-floppy-disk"></i>Lưu ngưỡng</button>
              <button type="button" class="btn reset"><i class="ph ph-arrow-counter-clockwise"></i>Khôi phục mặc định</button>
              <span class="saved" role="status"></span>
            </div>
          </form>
        </section>

        <div class="s5 set-side">
          <section class="panel">
            <div class="ph-head">
              <div class="ph-ico"><i class="ph ph-bell-ringing"></i></div>
              <div><h2>Cảnh báo trên trình duyệt</h2><div class="sub">Khi báo cháy, gas cao hoặc thiết bị mất kết nối</div></div>
            </div>
            <div class="ctl-row first">
              <div><div class="lbl">Thông báo hệ thống</div><div class="hint" data-k="notifyHint"></div></div>
              <div class="end"><button class="switch" role="switch" data-k="notify" aria-label="Bật tắt thông báo"></button></div>
            </div>
            <div class="ctl-row">
              <div><div class="lbl">Âm thanh báo cháy</div><div class="hint">Còi kêu trên máy đang mở dashboard</div></div>
              <div class="end">
                <button class="btn sm" data-k="test"><i class="ph ph-play"></i>Phát thử</button>
                <button class="switch" role="switch" data-k="sound" aria-label="Bật tắt âm thanh"></button>
              </div>
            </div>
          </section>

          <section class="panel">
            <div class="ph-head">
              <div class="ph-ico"><i class="ph ph-lock-key"></i></div>
              <div><h2>Mã PIN</h2><div class="sub">Dùng khi tắt báo cháy hoặc tắt loa. Mã mặc định là ${DEFAULTS.pin}.</div></div>
            </div>
            <form class="pin-form" novalidate>
              ${fieldHTML('pinCur', 'Mã PIN hiện tại', '', 'type="password" inputmode="numeric" autocomplete="off" maxlength="6"')}
              ${fieldHTML('pinNew', 'Mã PIN mới (4 - 6 chữ số)', '', 'type="password" inputmode="numeric" autocomplete="off" maxlength="6"')}
              ${fieldHTML('pinNew2', 'Nhập lại mã PIN mới', '', 'type="password" inputmode="numeric" autocomplete="off" maxlength="6"')}
              <div class="set-actions">
                <button type="submit" class="btn primary"><i class="ph ph-key"></i>Đổi mã PIN</button>
                <span class="saved" role="status"></span>
              </div>
            </form>
          </section>
        </div>
      </div>
    </section>`);

  // Báo cáo email: chỉ khi đã đăng nhập (chạy với backend thật)
  if (currentUser()) $('.set-side', el).prepend(createNotifyPanel().el);

  const k = name => $(`[data-k="${name}"]`, el);
  const field = id => $(`[data-field="${id}"]`, el);
  const setError = (id, msg) => {
    const f = field(id);
    f.classList.toggle('invalid', !!msg);
    setText($('.err', f), msg ?? '');
    $('input', f).toggleAttribute('aria-invalid', !!msg);
  };

  const drawBars = () => {
    const v = Object.fromEntries(FIELDS.map(f => {
      const n = parseFloat($(`#set-${f.key}`, el).value.replace(',', '.'));
      return [f.key, Number.isFinite(n) ? n * (f.scale ?? 1) : T[f.key]];
    }));
    el.querySelectorAll('[data-bar]').forEach(node => {
      const b = BARS[node.dataset.bar], cur = latest(node.dataset.bar);
      let from = 0;
      const zones = b.zones(v).map(([to, kind]) => {
        const l = Math.max(0, Math.min(100, from / b.max * 100)), r = Math.max(l, Math.min(100, to / b.max * 100));
        from = Math.max(from, to);
        return `<i class="${kind}" style="left:${l}%;width:${r - l}%"></i>`;
      }).join('');
      const pos = cur == null ? null : Math.min(100, Math.max(0, cur / b.max * 100));
      const val = cur == null ? '--' : b.dec ? cur.toFixed(b.dec).replace('.', ',') : Math.round(cur);
      setHTML(node, `<div class="zb-top"><span>${b.label}</span><b class="num">Hiện tại ${val} ${b.unit}</b></div>
        <div class="zb-track">${zones}${pos == null ? '' : `<span class="zb-now" style="left:${pos}%"></span>`}</div>
        <div class="zb-axis"><span>0</span><span>${b.max} ${b.unit}</span></div>`);
    });
  };
  el.addEventListener('input', e => { if (e.target.closest('.thresholds')) drawBars(); });
  const savedOk = (node, msg) => {
    setHTML(node, `<i class="ph-fill ph-check-circle"></i>${msg}`);
    node.classList.remove('pop'); void node.offsetWidth; node.classList.add('pop');
  };

  /* ---------- Ngưỡng ---------- */
  const thForm = $('.thresholds', el), thSaved = $('.saved', thForm);
  const fillThresholds = () => FIELDS.forEach(f => { $(`#set-${f.key}`, el).value = T[f.key] / (f.scale ?? 1); });
  fillThresholds();

  thForm.addEventListener('submit', e => {
    e.preventDefault();
    const values = Object.fromEntries(FIELDS.map(f => {
      const raw = $(`#set-${f.key}`, el).value.trim().replace(',', '.');
      return [f.key, raw === '' ? NaN : +raw * (f.scale ?? 1)];
    }));
    const errors = validateThresholds(values);
    FIELDS.forEach(f => setError(f.key, errors[f.key] && (f.scale ? errors[f.key].replace(/\d+/g, n => n / f.scale) : errors[f.key])));
    if (Object.keys(errors).length) { setText(thSaved, ''); return; }
    saveSettings(values);
    sendCommand({ config: values });
    addLog('sys', 'on', 'sliders-horizontal', 'Đã cập nhật ngưỡng cảnh báo');
    savedOk(thSaved, `Đã lưu và gửi xuống ESP32 lúc ${fmtTime(Date.now())}`);
    notify();
  });

  $('.reset', thForm).addEventListener('click', () => {
    resetThresholds();
    fillThresholds();
    FIELDS.forEach(f => setError(f.key, null));
    sendCommand({ config: Object.fromEntries(FIELDS.map(f => [f.key, T[f.key]])) });
    addLog('sys', '', 'arrow-counter-clockwise', 'Đã khôi phục ngưỡng mặc định');
    savedOk(thSaved, 'Đã khôi phục mặc định');
    drawBars();
    notify();
  });

  /* ---------- PIN ---------- */
  const pinForm = $('.pin-form', el), pinSaved = $('.saved', pinForm);
  pinForm.addEventListener('submit', e => {
    e.preventDefault();
    const v = id => $(`#set-${id}`, el).value;
    const errs = {};
    if (v('pinCur') !== prefs.pin) errs.pinCur = 'Mã PIN hiện tại không đúng';
    if (!/^\d{4,6}$/.test(v('pinNew'))) errs.pinNew = 'Gồm 4 - 6 chữ số';
    else if (v('pinNew') !== v('pinNew2')) errs.pinNew2 = 'Hai lần nhập không khớp';
    ['pinCur', 'pinNew', 'pinNew2'].forEach(id => setError(id, errs[id]));
    if (Object.keys(errs).length) { setText(pinSaved, ''); return; }
    saveSettings({ pin: v('pinNew') });
    addLog('sys', 'on', 'key', 'Đã đổi mã PIN');
    pinForm.reset();
    savedOk(pinSaved, `Đã đổi lúc ${fmtTime(Date.now())}`);
  });

  /* ---------- Thông báo ---------- */
  k('notify').addEventListener('click', async () => {
    if (prefs.notify) saveSettings({ notify: false });
    else if (await requestNotifyPermission() === 'granted') saveSettings({ notify: true });
    notify();
  });
  k('sound').addEventListener('click', () => { saveSettings({ sound: !prefs.sound }); notify(); });
  k('test').addEventListener('click', playTestSound);

  function update() {
    drawBars();
    const perm = notifyPermission();
    k('notify').setAttribute('aria-checked', prefs.notify && perm === 'granted');
    k('notify').disabled = perm === 'unsupported' || perm === 'denied';
    setText(k('notifyHint'),
      perm === 'unsupported' ? 'Trình duyệt này không hỗ trợ thông báo'
      : perm === 'denied' ? 'Trình duyệt đang chặn thông báo. Mở lại quyền trong cài đặt trang web.'
      : 'Hiện thông báo kể cả khi đang mở tab khác');
    k('sound').setAttribute('aria-checked', prefs.sound);
  }

  return { el, update };
}
