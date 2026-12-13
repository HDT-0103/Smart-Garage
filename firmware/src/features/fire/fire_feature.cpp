#include "fire_feature.h"
#include "config.h"
#include "topics.h"
#include "../../core/mqtt_client.h"
#include "../environment/env_feature.h"

static bool alarmOn = false;
static bool sirenEnabled = true;
static bool redLedState = false;
static unsigned long lastBlink = 0;
static bool suppressed = false; // Tạm ngừng báo lại khi đã tắt từ web nhưng chỉ số vẫn cao
static String alarmCause = "";

static bool prevAlarm = false;
static bool prevSiren = true;
static bool prevSuppressed = false;

void firePublishState() {
  JsonDocument doc;
  doc["alarm"]  = alarmOn;
  doc["cause"]  = alarmOn ? alarmCause : "";
  doc["siren"]  = sirenEnabled;
  doc["suppressed"] = suppressed;
  mqttPublishJson(TOPIC_FIRE_STATE, doc, true);
}

// Chỉ số đang vượt ngưỡng báo cháy (nhiệt độ chỉ tính khi DHT11 đã đọc được)
static bool overThreshold() {
  float temp = envGetTemp();
  return envGetIr() > IR_FIRE_ADC || envGetGas() >= GAS_FIRE || (!isnan(temp) && temp >= TEMP_FIRE);
}

void fireInit() {
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_ALARM, OUTPUT);
  digitalWrite(PIN_BUZZER, LOW);
  digitalWrite(PIN_LED_ALARM, LOW);
}

void fireLoop() {
  bool over = overThreshold();
  if (suppressed && !over) {
    suppressed = false;
  }

  if (!alarmOn && !suppressed && over) {
    alarmOn = true;
    alarmCause = envGetIr() > IR_FIRE_ADC ? "ir" : (envGetGas() >= GAS_FIRE ? "gas" : "temp");
    if (alarmCause == "ir") envPublishReading();
  }

  // Còi kêu liên tục, LED đỏ đổi trạng thái mỗi ALARM_BLINK_MS, dùng millis() để không chặn vòng lặp
  digitalWrite(PIN_BUZZER, (alarmOn && sirenEnabled) ? HIGH : LOW);
  if (alarmOn) {
    if (millis() - lastBlink >= ALARM_BLINK_MS) {
      redLedState = !redLedState;
      lastBlink = millis();
    }
  } else {
    redLedState = false;
  }
  digitalWrite(PIN_LED_ALARM, redLedState ? HIGH : LOW);

  if (alarmOn != prevAlarm || sirenEnabled != prevSiren || suppressed != prevSuppressed) {
    prevAlarm = alarmOn;
    prevSiren = sirenEnabled;
    prevSuppressed = suppressed;
    firePublishState();
  }
}

void fireHandleCommand(const String& topic, JsonDocument& doc) {
  if (topic == TOPIC_CMD_FIRE && doc["alarm"].is<bool>()) {
    if (!doc["alarm"].as<bool>()) {
      alarmOn = false;
      suppressed = overThreshold();
      alarmCause = "";
      firePublishState();
    }
  } else if (topic == TOPIC_CMD_SIREN && doc["enabled"].is<bool>()) {
    sirenEnabled = doc["enabled"].as<bool>();
    firePublishState();
  }
}

bool fireIsAlarmOn() {
  return alarmOn;
}
