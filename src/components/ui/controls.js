// Các mảnh giao diện nhỏ dùng lại nhiều nơi
import './controls.css';
import { T } from '../../config.js';
import { latest, isEnvOnline } from '../../store.js';

/** Nhãn trạng thái: luôn có icon + chữ, màu không đứng một mình */
export const tag = (kind, icon, label) =>
  `<span class="tag ${kind}"><i class="ph-bold ph-${icon}"></i>${label}</span>`;

/**
 * Nhóm nút chọn một (segmented control).
 * @param {HTMLElement} el   phần tử .seg chứa các <button data-value="...">
 * @param {(value: string) => void} onChange
 */
export function bindSegment(el, onChange) {
  el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => onChange(b.dataset.value)));
  return value => el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.value === value));
}

/** Nhãn đánh giá cho từng chỉ số môi trường */
export const lostTag = () => tag('crit', 'wifi-slash', 'Mất tín hiệu');

export function envTags() {
  if (!isEnvOnline()) return { temp: lostTag(), hum: lostTag(), gas: lostTag(), air: lostTag(), ir: lostTag() };
  const temp = latest('temp'), hum = latest('hum'), gas = latest('gas'), air = latest('air'), ir = latest('ir');
  return {
    temp: temp >= T.tempFire ? tag('crit', 'fire', 'Nguy hiểm') : temp >= T.tempWarn ? tag('warn', 'warning', 'Cao') : tag('good', 'check', 'Bình thường'),
    hum: hum < T.humLow || hum > T.humHigh ? tag('warn', 'warning', hum > T.humHigh ? 'Ẩm cao' : 'Khô') : tag('good', 'check', 'Bình thường'),
    gas: gas >= T.gasFire ? tag('crit', 'fire', 'Nguy hiểm') : gas >= T.gasFanOn ? tag('warn', 'warning', 'Cao') : tag('good', 'check', 'An toàn'),
    ir: ir == null ? tag('idle', 'minus', 'Chưa có dữ liệu') : ir > T.irFire ? tag('crit', 'fire', 'Vượt ngưỡng') : tag('good', 'check', 'Trong ngưỡng'),
    air: air == null ? tag('idle', 'minus', 'Chưa có') : air >= T.airFanOn ? tag('warn', 'warning', 'Kém') : tag('good', 'check', 'Tốt'),
  };
}
