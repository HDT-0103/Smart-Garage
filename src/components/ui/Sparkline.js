// Biểu đồ đường một chuỗi, có đường ngưỡng và tooltip khi rê chuột.
import './Sparkline.css';
import { fmtTime, fmtDec } from '../../utils/format.js';

const W = 300, H = 100, TOP = 6, BOT = 2;
let uid = 0;

/**
 * @param {object} o
 * @param {string} o.unit         đơn vị hiển thị trong tooltip
 * @param {number} [o.dec=0]      số chữ số thập phân
 * @param {number} [o.pad=0]      khoảng đệm trên/dưới trục y
 * @param {number} [o.floor]      không cho trục y xuống dưới giá trị này
 * @param {number} [o.threshold]  vẽ đường ngưỡng nét đứt
 * @param {string} [o.thLabel]    nhãn của đường ngưỡng
 * @param {boolean} [o.tall]      biểu đồ cao 180px thay vì 96px
 */
export function createSparkline(o) {
  const gid = `spark-grad-${++uid}`;
  const el = document.createElement('div');
  el.className = 'chart' + (o.tall ? ' tall' : '');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"></svg>
    <div class="tip"></div><i class="end-dot"></i>
    ${o.thLabel ? `<span class="th">${o.thLabel}</span>` : ''}
    <div class="axis-x"><span>2 phút trước</span><span>Bây giờ</span></div>`;
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), th = el.querySelector('.th'), dot = el.querySelector('.end-dot');
  let data = [], hover = null;

  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect();
    hover = Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left) / r.width) * (data.length - 1))));
    draw();
  });
  svg.addEventListener('pointerleave', () => { hover = null; tip.style.opacity = 0; draw(); });

  function draw() {
    if (!data.length) {
      svg.replaceChildren();
      tip.style.opacity = 0;
      return;
    }
    if (el.offsetParent === null) return; // đang ẩn thì bỏ qua
    const ph = svg.clientHeight || 96;
    const vals = data.map(d => d.v);
    let lo = Math.min(...vals) - (o.pad ?? 0), hi = Math.max(...vals) + (o.pad ?? 0);
    if (o.threshold != null) {
      hi = Math.max(hi, o.threshold + (o.pad ?? 0));
      lo = Math.min(lo, o.threshold - (o.pad ?? 0));
    }
    if (o.floor != null) lo = Math.max(o.floor, lo);
    const x = i => (data.length > 1 ? i / (data.length - 1) : 1) * W; // 1 điểm thì vẽ ở mép phải
    const y = v => TOP + (1 - (v - lo) / (hi - lo)) * (H - TOP - BOT);
    const pts = data.map((d, i) => `${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join(' ');
    const line = (x1, y1, x2, y2, extra) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" vector-effect="non-scaling-stroke" ${extra}/>`;

    svg.innerHTML = `
      <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--accent)" stop-opacity=".16"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/>
      </linearGradient></defs>
      ${line(0, H - BOT, W, H - BOT, 'stroke="var(--line)"')}
      ${o.threshold != null ? line(0, y(o.threshold), W, y(o.threshold), 'class="th-line" stroke="var(--warn)" stroke-dasharray="3 3"') : ''}
      <polygon points="0,${H - BOT} ${pts} ${W},${H - BOT}" fill="url(#${gid})"/>
      <polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      ${hover != null ? line(x(hover), TOP, x(hover), H - BOT, 'stroke="var(--muted)"') : ''}`;

    const last = data[data.length - 1];
    dot.style.left = '100%';
    dot.style.top = `${y(last.v) / H * ph}px`;
    dot.classList.toggle('over', o.threshold != null && (o.exclusiveThreshold ? last.v > o.threshold : last.v >= o.threshold));
    if (th) th.style.top = `${y(o.threshold) / H * ph - 17}px`;
    if (hover != null) {
      const d = data[hover], r = svg.getBoundingClientRect();
      tip.innerHTML = `<b class="num">${fmtDec(d.v, o.dec ?? 0)} ${o.unit}</b> lúc ${fmtTime(d.t)}`;
      tip.style.left = `${Math.min(Math.max(x(hover) / W * r.width, 70), r.width - 70)}px`;
      tip.style.top = `${y(d.v) / H * ph - 8}px`;
      tip.style.opacity = 1;
    }
  }

  return {
    el,
    update(series) {
      data = series;
      if (hover >= data.length) hover = null;
      dot.hidden = !data.length;
      if (th) th.hidden = !data.length;
      draw();
    },
    // Đổi tuỳ chọn lúc chạy, ví dụ khi người dùng sửa ngưỡng trong Cài đặt
    setOptions(next) {
      Object.assign(o, next);
      if (th && next.thLabel) th.textContent = next.thLabel;
    },
  };
}
