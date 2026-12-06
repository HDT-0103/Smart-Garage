#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

/**
 * TÍNH NĂNG 2 (MẠCH): ĐÈN TỰ ĐỘNG SIÊU ÂM (HC-SR04 + LED)
 * - Đo khoảng cách bằng HC-SR04, tự bật LED giữ trong LIGHT_HOLD_MS khi có người/xe tới gần.
 * - Hỗ trợ bật/tắt bằng tay hoặc chuyển về auto qua lệnh MQTT từ web.
 */

void lightingInit();
void lightingLoop();
void lightingHandleCommand(const String& topic, JsonDocument& doc);
