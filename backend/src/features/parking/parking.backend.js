/**
 * TÍNH NĂNG 1: CẬP NHẬT XE TRỐNG (PARKING)
 * - Nhận dữ liệu từ cảm biến từ trường (Hall A3144 / QMC5883L) trên topic: garage/slot/<id>
 * - Payload mẫu: { "occupied": true, "field": 135 }
 */
import { SLOT_IDS } from '../../config/layout.js';
import { saveEvent } from '../../storage/history.js';

const slots = Object.fromEntries(
  SLOT_IDS.map(id => [id, { id, occupied: false, field: 0, updatedAt: null }])
);

/**
 * Xử lý dữ liệu khi trạng thái ô đỗ thay đổi.
 * Mỗi lần xe vào / ra được lưu vào bảng events (feature = 'parking') để thống kê lượt xe.
 */
export function handleSlotMessage(slotId, data) {
  const slot = slots[slotId];
  if (!slot || typeof data?.occupied !== 'boolean') return null;

  // Chỉ lưu khi đã biết trạng thái trước đó và nó thật sự đổi
  // (lần đầu sau khi backend khởi động là tin retained, không phải xe vừa vào/ra)
  if (slot.updatedAt !== null && slot.occupied !== data.occupied) {
    saveEvent('parking', data.occupied ? 'car_in' : 'car_out', slotId, { field: data.field });
  }

  slot.occupied = data.occupied;
  if (typeof data.field === 'number') slot.field = data.field;
  slot.updatedAt = Date.now();

  console.log(`[PARKING] Ô ${slotId}: ${slot.occupied ? 'CÓ XE' : 'TRỐNG'} (field=${slot.field} uT)`);
  return slot;
}

export function getParkingState() {
  return slots;
}
