#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

/**
 * TÍNH NĂNG 3b (MẠCH): BÁO CHÁY TỰ ĐỘNG & TẠI CHỖ
 * - Tự kích hoạt còi + đèn đỏ ngay trên ESP32 khi một trong các điều kiện đúng (toán tử OR):
 *   IR phát hiện tín hiệu, MQ-2 >= GAS_FIRE, nhiệt độ hợp lệ >= TEMP_FIRE.
 * - Đã báo thì giữ nguyên (kể cả khi chỉ số về bình thường) cho tới khi tắt từ web bằng mã PIN.
 * - Hoạt động độc lập kể cả khi mất WiFi/MQTT.
 * - Nhận lệnh tắt báo cháy / tắt mở còi từ web qua MQTT.
 */

void fireInit();
void fireLoop();
void fireHandleCommand(const String& topic, JsonDocument& doc);
void firePublishState();
bool fireIsAlarmOn();
