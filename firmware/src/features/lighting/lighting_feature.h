#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

/**
 * TÍNH NĂNG 2 (MẠCH): ĐÈN TỰ ĐỘNG SIÊU ÂM (Grove Ultrasonic + LED vàng)
 * - Đo khoảng cách, vật trong LIGHT_MIN_CM..LIGHT_DIST_CM (2..150 cm) thì bật LED,
 *   giữ sáng LIGHT_HOLD_MS (8 giây) sau lần phát hiện cuối, dùng millis() thay vì delay().
 * - Hỗ trợ bật/tắt bằng tay hoặc chuyển về auto qua lệnh MQTT từ web.
 */

void lightingInit();
void lightingLoop();
void lightingHandleCommand(const String& topic, JsonDocument& doc);
void lightingPublishState();
