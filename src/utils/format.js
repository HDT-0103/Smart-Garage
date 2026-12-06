export const now = () => Date.now();
export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];

export const fmtTime = t => (t == null ? '--' : new Date(t).toLocaleTimeString('vi-VN', { hour12: false }));
export const fmtDate = t => new Date(t).toLocaleDateString('vi-VN');

export function fmtDur(ms) {
  const m = Math.floor(ms / 60e3), h = Math.floor(m / 60);
  if (h) return `${h} giờ ${m % 60} phút`;
  if (m) return `${m} phút`;
  return `${Math.max(0, Math.floor(ms / 1000))} giây`;
}

// Số thập phân kiểu Việt Nam: 30,4
export const fmtDec = (v, dec = 1) => (v == null ? '--' : v.toFixed(dec).replace('.', ','));

// Số nguyên, '--' khi chưa có dữ liệu
export const fmtInt = v => (v == null ? '--' : String(Math.round(v)));

export function fmtAgo(t) {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s} giây trước`;
  return `${fmtDur(Date.now() - t)} trước`;
}
