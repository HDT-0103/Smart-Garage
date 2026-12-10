/**
 * ĐIỂM KHỞI CHẠY FIRMWARE ESP32 - SMART GARAGE
 * File này chỉ gọi init() và loop() của Core (WiFi, MQTT) và từng tính năng riêng lẻ.
 * Thầy hỏi vấn đáp tới tính năng nào -> mở đúng thư mục trong src/features/<tính-năng>/.
 */
#include <Arduino.h>
#include "config.h"
#include "topics.h"
#include "core/wifi_manager.h"
#include "core/mqtt_client.h"

#if FEATURE_ENV_ENABLED
  #include "features/environment/env_feature.h"
#endif
#if FEATURE_FIRE_ENABLED
  #include "features/fire/fire_feature.h"
#endif
#if FEATURE_FAN_ENABLED
  #include "features/fan/fan_feature.h"
#endif
#if FEATURE_PARKING_ENABLED
  #include "features/parking/parking_feature.h"
#endif
#if FEATURE_LIGHTING_ENABLED
  #include "features/lighting/lighting_feature.h"
#endif

static void onMqttConnected() {
#if FEATURE_PARKING_ENABLED
  parkingPublishState();
#endif
#if FEATURE_LIGHTING_ENABLED
  lightingPublishState();
#endif
#if FEATURE_FAN_ENABLED
  fanPublishState();
#endif
#if FEATURE_FIRE_ENABLED
  firePublishState();
#endif
}

static void onMqttCommand(const String& topic, JsonDocument& doc) {
  if (topic == TOPIC_CMD_CONFIG) {
    if (doc["gasFanOn"].is<int>())     GAS_FAN_ON = doc["gasFanOn"].as<int>();
    if (doc["gasFanOff"].is<int>())    GAS_FAN_OFF = doc["gasFanOff"].as<int>();
    if (doc["gasFire"].is<int>())      GAS_FIRE = doc["gasFire"].as<int>();
    if (doc["airFanOn"].is<int>())     AIR_FAN_ON = doc["airFanOn"].as<int>();
    if (doc["airFanOff"].is<int>())    AIR_FAN_OFF = doc["airFanOff"].as<int>();
    if (doc["tempFire"].is<float>())   TEMP_FIRE = doc["tempFire"].as<float>();
    if (doc["lightHoldMs"].is<unsigned long>()) LIGHT_HOLD_MS = doc["lightHoldMs"].as<unsigned long>();
    Serial.println("[CONFIG] Đã cập nhật ngưỡng từ Web!");
    return;
  }
#if FEATURE_LIGHTING_ENABLED
  lightingHandleCommand(topic, doc);
#endif
#if FEATURE_FIRE_ENABLED
  fireHandleCommand(topic, doc);
#endif
#if FEATURE_FAN_ENABLED
  fanHandleCommand(topic, doc);
#endif
}

void setup() {
  Serial.begin(115200);
  wifiInit();
  mqttInit(onMqttCommand, onMqttConnected);

#if FEATURE_ENV_ENABLED
  envInit();
#endif
#if FEATURE_FIRE_ENABLED
  fireInit();
#endif
#if FEATURE_FAN_ENABLED
  fanInit();
#endif
#if FEATURE_PARKING_ENABLED
  parkingInit();
#endif
#if FEATURE_LIGHTING_ENABLED
  lightingInit();
#endif
}

void loop() {
  wifiLoop();
  mqttLoop();

#if FEATURE_ENV_ENABLED
  envLoop();
#endif
#if FEATURE_FIRE_ENABLED
  fireLoop();
#endif
#if FEATURE_FAN_ENABLED
  fanLoop();
#endif
#if FEATURE_PARKING_ENABLED
  parkingLoop();
#endif
#if FEATURE_LIGHTING_ENABLED
  lightingLoop();
#endif
}
