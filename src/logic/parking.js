import { state, notify } from '../store.js';
import { now } from '../utils/format.js';
import { addLog } from './log.js';

// Gọi khi cảm biến từ trường của một ô đổi trạng thái
export function setOccupied(id, occupied, field) {
  const s = state.slots[id];
  if (field != null) s.field = field;
  if (s.occupied === occupied && !s.pending) return;
  s.occupied = occupied;
  s.pending = false;
  s.since = now();
  addLog('park', '', occupied ? 'car-simple' : 'arrow-square-out', occupied ? `Xe đã đỗ vào ô ${id}` : `Xe rời ô ${id}`);
  notify();
}
