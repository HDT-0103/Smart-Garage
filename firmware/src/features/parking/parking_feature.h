#pragma once

/**
 * TÍNH NĂNG 1 (MẠCH): CẢM BIẾN Ô ĐỖ XE (HALL / TỪ TRƯỜNG)
 * - Đọc trạng thái cảm biến Hall A3144 (hoặc QMC5883L) theo chu kỳ PARKING_INTERVAL_MS.
 * - Chỉ gửi MQTT lên topic garage/slot/<id> khi trạng thái có xe/trống thay đổi.
 */

void parkingInit();
void parkingLoop();
