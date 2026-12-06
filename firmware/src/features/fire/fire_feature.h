#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

/**
 * TÍNH NĂNG 3b (MẠCH): BÁO CHÁY TỰ ĐỘNG & TẠI CHỖ
 * - Tự kích hoạt còi + đèn đỏ ngay trên ESP32 khi gas >= GAS_FIRE, temp >= TEMP_FIRE hoặc bấm nút.
 * - Hoạt động độc lập kể cả khi mất WiFi/MQTT.
 * - Nhận lệnh tắt báo cháy / tắt mở còi từ web qua MQTT.
 */

void fireInit();
void fireLoop();
void fireHandleCommand(const String& topic, JsonDocument& doc);
bool fireIsAlarmOn();
