// Bốn panel môi trường: nhiệt độ, độ ẩm (DHT11), khí gas (MQ-2), không khí (MQ-135), mỗi panel có biểu đồ 2 phút
import { html, $, setHTML, setText } from '../../utils/dom.js';
import { latest, isEnvOnline, envUpdatedAt } from '../../store.js';
import { T } from '../../config.js';
import { fmtDec, fmtTime, fmtInt } from '../../utils/format.js';
import { envTags } from '../../components/ui/controls.js';
import { createSparkline } from '../../components/ui/Sparkline.js';
import { createGauge } from '../../components/ui/Gauge.js';

// sub/chart là hàm để đọc ngưỡng mới nhất (có thể đổi trong Cài đặt)
const METRICS = [
  { key: 'ir', span: 's12', title: 'Cảm biến lửa IR', icon: 'flame',
    sub: () => `Mức IR quy đổi · báo cháy khi vượt ${T.irFire} ADC`,
    value: v => fmtInt(v) + '<small>ADC</small>',
    chart: () => ({ unit: 'ADC', pad: 100, floor: 0, threshold: T.irFire, exclusiveThreshold: true, thLabel: 'Ngưỡng ' + T.irFire }) },
  { key: 'temp', title: 'Nhiệt độ', icon: 'thermometer',
    sub: () => `Cảnh báo từ ${T.tempWarn}°C · báo cháy từ ${T.tempFire}°C`,
    value: v => `${fmtDec(v)}<small>°C</small>`, chart: () => ({ unit: '°C', dec: 1, pad: 1.5 }) },
  { key: 'hum', title: 'Độ ẩm', icon: 'drop',
    sub: () => `Khoảng dễ chịu ${T.humLow} - ${T.humHigh}%`,
    value: v => `${fmtInt(v)}<small>%</small>`, chart: () => ({ unit: '%', pad: 4 }) },
  { key: 'gas', title: 'Khí gas (MQ-2)', icon: 'cloud-warning',
    sub: () => `ADC 0-4095 · quạt bật từ ${T.gasFanOn} · báo cháy từ ${T.gasFire}`,
    value: v => `${fmtInt(v)}<small>ADC</small>`,
    chart: () => ({ unit: 'ADC', pad: 100, floor: 0, threshold: T.gasFanOn, thLabel: `Bật quạt ${T.gasFanOn}` }),
    gauge: () => [
      { v: T.gasFanOff, kind: 'good', label: 'Bình thường' },
      { v: T.gasFanOn, kind: 'mid', label: 'Hơi cao' },
      { v: T.gasFire, kind: 'warn', label: 'Cao, quạt bật' },
      { v: 4095, kind: 'crit', label: 'Mức báo cháy' },
    ] },
  { key: 'air', title: 'Không khí (MQ-135)', icon: 'wind',
    sub: () => `ADC 0-4095 · quạt bật từ ${T.airFanOn}`,
    value: v => `${fmtInt(v)}<small>ADC</small>`,
    chart: () => ({ unit: 'ADC', pad: 100, floor: 0, threshold: T.airFanOn, thLabel: `Bật quạt ${T.airFanOn}` }),
    gauge: () => [
      { v: T.airFanOff, kind: 'good', label: 'Tốt' },
      { v: T.airFanOn, kind: 'mid', label: 'Trung bình' },
      { v: 4095, kind: 'warn', label: 'Kém, quạt bật' },
    ] },
];

export function createEnvPanels() {
  const panels = METRICS.map(m => {
    const el = html(`
      <section class="panel ${m.span ?? 's3'}">
        <div class="ph-head">
          <div class="ph-ico"><i class="ph ph-${m.icon}"></i></div>
          <div><h2>${m.title}</h2><div class="sub"></div></div>
          <div class="right tag-host"></div>
        </div>
        <div class="big-val num"></div>
        <div class="sub stale-note" hidden></div>
      </section>`);
    // Gas và không khí: đồng hồ kim thay cho số lớn, biểu đồ thấp hơn
    const gauge = m.gauge ? createGauge({ zones: m.gauge, unit: 'ADC' }) : null;
    if (gauge) $('.big-val', el).replaceWith(gauge.el);
    const chart = createSparkline({ ...m.chart(), tall: !gauge });
    el.append(chart.el);
    return { m, el, chart, gauge, sub: $('.sub', el), val: $('.big-val', el), tag: $('.tag-host', el), note: $('.stale-note', el) };
  });

  function update(state) {
    const tags = envTags(), online = isEnvOnline();
    const t = latest('temp'), hm = latest('hum'), g = latest('gas'), a = latest('air');
    const lv = {
      temp: t >= T.tempFire ? 'crit' : t >= T.tempWarn ? 'warn' : '',
      hum: hm < T.humLow || hm > T.humHigh ? 'warn' : '',
      gas: g >= T.gasFire ? 'crit' : g >= T.gasFanOn ? 'warn' : '',
      ir: latest('ir') > T.irFire ? 'crit' : '',
      air: a >= T.airFanOn ? 'warn' : '',
    };
    panels.forEach(({ m, el, chart, gauge, sub, val, tag, note }) => {
      el.dataset.lv = online ? lv[m.key] : 'lost';
      setText(sub, m.sub());
      if (gauge) gauge.update(latest(m.key), !online);
      else {
        setHTML(val, m.value(latest(m.key)));
        val.classList.toggle('stale-val', !online);
      }
      setHTML(tag, tags[m.key]);
      note.hidden = online;
      if (!online) setText(note, `Mất kết nối ESP32 trung tâm. Giá trị cuối cùng nhận lúc ${fmtTime(envUpdatedAt())}.`);
      chart.setOptions(m.chart());
      chart.update(state.env[m.key]);
    });
  }

  return { els: panels.map(p => p.el), update };
}
