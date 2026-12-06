// Thanh công cụ mô phỏng, chỉ hiện ở chế độ mô phỏng (xem App.js)
import './SimBar.css';
import { html } from '../utils/dom.js';
import { simCarArrive, simCarLeave, simWalker, simGasLeak, simDisconnect } from '../services/simulator.js';
import { pressFireButton, simIrDetected } from '../logic/fire.js';

const ACTIONS = [
  { icon: 'person-simple-walk', label: 'Người đi bộ', run: simWalker },
  { icon: 'car-simple', label: 'Xe vào', run: () => simCarArrive() },
  { icon: 'arrow-square-out', label: 'Xe ra', run: () => simCarLeave() },
  { icon: 'cloud-warning', label: 'Rò rỉ gas', run: simGasLeak },
  { icon: 'hand-pointing', label: 'Nhấn nút báo cháy', run: pressFireButton },
  { icon: 'flame', label: 'IR phát hiện lửa', run: simIrDetected },
  { icon: 'wifi-slash', label: 'Mất kết nối ESP32', run: () => simDisconnect('main') },
];

export function createSimBar() {
  const el = html(`<div class="sim" aria-label="Công cụ mô phỏng"><strong>Mô phỏng</strong></div>`);
  ACTIONS.forEach(a => {
    const b = html(`<button class="btn sm"><i class="ph ph-${a.icon}"></i>${a.label}</button>`);
    b.addEventListener('click', a.run);
    el.append(b);
  });
  return { el };
}
