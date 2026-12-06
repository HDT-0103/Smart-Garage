import { state, notify } from '../store.js';
import { now } from '../utils/format.js';
import { addLog } from './log.js';

// Gọi khi cảm biến từ trường của một ô đổi trạng thái.
// quiet: không ghi nhật ký (dùng khi nạp trạng thái ban đầu từ backend)
export function setOccupied(id, occupied, field, { quiet = false } = {}) {
  const s = state.slots[id];
  if (!s) return;
  if (field != null) s.field = field;
  if (s.occupied === occupied && !s.pending) return;
  s.occupied = occupied;
  s.pending = false;
  s.since = now();
  if (!quiet) addLog('park', '', occupied ? 'car-simple' : 'arrow-square-out', occupied ? `Xe đã đỗ vào ô ${id}` : `Xe rời ô ${id}`);
  notify();
}
