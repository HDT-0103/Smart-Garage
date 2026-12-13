// Số chạy từ giá trị cũ tới giá trị mới (lần đầu chạy từ 0).
// suffix là HTML gắn sau số, ví dụ '<small>°C</small>'.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const fmt = (v, dec) => (v == null || Number.isNaN(v) ? '--' : dec ? v.toFixed(dec).replace('.', ',') : String(Math.round(v)));

export function countTo(node, value, { dec = 0, suffix = '', dur = 800 } = {}) {
  if (node._target === value && node._suffix === suffix) return;
  node._target = value;
  node._suffix = suffix;
  cancelAnimationFrame(node._raf);
  const from = node._cur ?? 0;
  if (value == null || reduce || document.hidden || from === value) {
    node._cur = value;
    node.innerHTML = fmt(value, dec) + suffix;
    return;
  }
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    node._cur = k < 1 ? from + (value - from) * e : value;
    node.innerHTML = fmt(node._cur, dec) + suffix;
    if (k < 1) node._raf = requestAnimationFrame(step);
  };
  node._raf = requestAnimationFrame(step);
}
