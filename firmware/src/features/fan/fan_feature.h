#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

/**
 * TÍNH NĂNG 4 (MẠCH): QUẠT HÚT KHÍ ĐỘC (TRANSISTOR, GPIO 14)
 * - Chế độ Auto: tự bật khi MQ-2 >= GAS_FAN_ON hoặc MQ-135 >= AIR_FAN_ON hoặc đang báo cháy;
 *   tự tắt khi cả MQ-2 <= GAS_FAN_OFF và MQ-135 <= AIR_FAN_OFF (độ trễ ngưỡng, tránh bật tắt liên tục).
 * - Chế độ Manual: nhận lệnh bật/tắt trực tiếp từ web qua MQTT.
 */

void fanInit();
void fanLoop();
void fanHandleCommand(const String& topic, JsonDocument& doc);
void fanPublishState();
