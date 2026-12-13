// Đồng hồ kim nửa vòng cho giá trị ADC 0..4095 (MQ-2, MQ-135).
// Các vùng màu lấy theo ngưỡng hiện tại (đổi trong Cài đặt thì đồng hồ đổi theo).
import './Gauge.css';

const CX = 100, CY = 100, R = 78, MAX = 4095;
const pt = (v, r = R) => {
  const a = Math.PI * (1 - Math.min(MAX, Math.max(0, v)) / MAX);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
};
const arc = (from, to, r = R) => {
  const [x1, y1] = pt(from, r), [x2, y2] = pt(to, r);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

/**
 * @param {object} o
 * @param {() => {v:number, kind:string, label:string}[]} o.zones  ranh giới vùng (tăng dần) và màu
 * @param {string} o.unit
 */
export function createGauge(o) {
  const el = document.createElement('div');
  el.className = 'gauge';
  el.innerHTML = `<svg viewBox="0 0 200 108" role="img"></svg>
    <div class="g-val"><b class="num"></b><span></span></div>`;
  const svg = el.querySelector('svg'), val = el.querySelector('.g-val b'), lvl = el.querySelector('.g-val span');
  let shown = 0, target = 0, raf = 0, key = '';

  function drawStatic(zones) {
    let prev = 0;
    const parts = zones.map(z => {
      const p = `<path d="${arc(prev, z.v)}" class="z ${z.kind}"/>`;
      prev = z.v;
      return p;
    });
    const ticks = zones.slice(0, -1).map(z => {
      const [x1, y1] = pt(z.v, R + 9), [x2, y2] = pt(z.v, R - 9), [tx, ty] = pt(z.v, R + 19);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="tick"/><text x="${tx}" y="${ty}" class="tl">${z.v}</text>`;
    });
    svg.innerHTML = `<path d="${arc(0, MAX)}" class="track"/>${parts.join('')}${ticks.join('')}
      <g class="needle"><line x1="${CX}" y1="${CY}" x2="${CX - R + 16}" y2="${CY}"/><circle cx="${CX}" cy="${CY}" r="7"/></g>`;
  }

  function step() {
    shown += (target - shown) * 0.18;
    if (Math.abs(target - shown) < 1) shown = target;
    const deg = (Math.min(MAX, Math.max(0, shown)) / MAX) * 180;
    svg.querySelector('.needle')?.setAttribute('transform', `rotate(${deg} ${CX} ${CY})`);
    raf = shown === target ? 0 : requestAnimationFrame(step);
  }

  return {
    el,
    update(v, stale) {
      const zones = o.zones();
      const k = zones.map(z => z.v + z.kind).join();
      if (k !== key) { key = k; drawStatic(zones); }
      target = v ?? 0;
      const zone = zones.find(z => target < z.v) ?? zones[zones.length - 1];
      el.dataset.kind = zone.kind;
      val.textContent = v == null ? '--' : Math.round(v);
      lvl.textContent = `${o.unit} · ${zone.label}`;
      el.classList.toggle('stale-val', !!stale);
      if (!raf) raf = requestAnimationFrame(step);
    },
  };
}
