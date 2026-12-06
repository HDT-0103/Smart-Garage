// Ba panel môi trường: nhiệt độ, độ ẩm, khí gas, mỗi panel có biểu đồ 2 phút
import { html, $, setHTML, setText } from '../../utils/dom.js';
import { latest, isEnvOnline, envUpdatedAt } from '../../store.js';
import { T } from '../../config.js';
import { fmtDec, fmtTime, fmtInt } from '../../utils/format.js';
import { envTags } from '../../components/ui/controls.js';
import { createSparkline } from '../../components/ui/Sparkline.js';

// sub/chart là hàm để đọc ngưỡng mới nhất (có thể đổi trong Cài đặt)
const METRICS = [
  { key: 'temp', title: 'Nhiệt độ', icon: 'thermometer',
    sub: () => `Cảnh báo từ ${T.tempWarn}°C · báo cháy từ ${T.tempFire}°C`,
    value: v => `${fmtDec(v)}<small>°C</small>`, chart: () => ({ unit: '°C', dec: 1, pad: 1.5 }) },
  { key: 'hum', title: 'Độ ẩm', icon: 'drop',
    sub: () => `Khoảng dễ chịu ${T.humLow} - ${T.humHigh}%`,
    value: v => `${fmtInt(v)}<small>%</small>`, chart: () => ({ unit: '%', pad: 4 }) },
  { key: 'gas', title: 'Khí gas', icon: 'cloud-warning',
    sub: () => `Quạt bật từ ${T.gasFanOn} · báo cháy từ ${T.gasFire} ppm`,
    value: v => `${fmtInt(v)}<small>ppm</small>`,
    chart: () => ({ unit: 'ppm', pad: 40, floor: 0, threshold: T.gasFanOn, thLabel: `Bật quạt ${T.gasFanOn}` }) },
];

export function createEnvPanels() {
  const panels = METRICS.map(m => {
    const el = html(`
      <section class="panel s4">
        <div class="ph-head">
          <div class="ph-ico"><i class="ph ph-${m.icon}"></i></div>
          <div><h2>${m.title}</h2><div class="sub"></div></div>
          <div class="right tag-host"></div>
        </div>
        <div class="big-val num"></div>
        <div class="sub stale-note" hidden></div>
      </section>`);
    const chart = createSparkline({ ...m.chart(), tall: true });
    el.append(chart.el);
    return { m, el, chart, sub: $('.sub', el), val: $('.big-val', el), tag: $('.tag-host', el), note: $('.stale-note', el) };
  });

  function update(state) {
    const tags = envTags(), online = isEnvOnline();
    panels.forEach(({ m, chart, sub, val, tag, note }) => {
      setText(sub, m.sub());
      setHTML(val, m.value(latest(m.key)));
      val.classList.toggle('stale-val', !online);
      setHTML(tag, tags[m.key]);
      note.hidden = online;
      if (!online) setText(note, `Mất kết nối ESP32 trung tâm. Giá trị cuối cùng nhận lúc ${fmtTime(envUpdatedAt())}.`);
      chart.setOptions(m.chart());
      chart.update(state.env[m.key]);
    });
  }

  return { els: panels.map(p => p.el), update };
}
