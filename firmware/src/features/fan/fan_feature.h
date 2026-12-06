#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

/**
 * TÍNH NĂNG 4 (MẠCH): QUẠT HÚT KHÍ ĐỘC (RELAY / MOSFET)
 * - Chế độ Auto: tự bật khi gas >= GAS_FAN_ON hoặc đang báo cháy; tự tắt khi gas < GAS_FAN_OFF.
 * - Chế độ Manual: nhận lệnh bật/tắt trực tiếp từ web qua MQTT.
 */

void fanInit();
void fanLoop();
void fanHandleCommand(const String& topic, JsonDocument& doc);
