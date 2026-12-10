#pragma once

/**
 * TÍNH NĂNG 1 (MẠCH): CẢM BIẾN Ô ĐỖ XE (Grove Hall + nam châm dưới xe mô hình)
 * - Đọc 2 cảm biến Hall theo chu kỳ PARKING_INTERVAL_MS, LOW = có nam châm = có xe.
 * - Chỉ gửi MQTT lên topic garage/slot/<id> khi trạng thái có xe/trống thay đổi.
 */

void parkingInit();
void parkingLoop();
void parkingPublishState();
