#include "fire_feature.h"
#include "config.h"
#include "topics.h"
#include "../../core/mqtt_client.h"
#include "../environment/env_feature.h"

static bool alarmOn = false;
static bool sirenEnabled = true;
static bool buttonPressed = false;
static bool irDetected = false;
static bool redLedState = false;
static unsigned long lastBlink = 0;
static bool suppressed = false; // Tạm ngừng báo lại khi đã tắt từ web nhưng chỉ số vẫn cao
static String alarmCause = "";

static bool prevAlarm = false;
static bool prevSiren = true;
static bool prevBtn = false;
static bool prevSuppressed = false;

static void publishFireState() {
  JsonDocument doc;
  doc["alarm"]  = alarmOn;
  doc["cause"]  = alarmOn ? alarmCause : "";
  doc["siren"]  = sirenEnabled;
  doc["button"] = buttonPressed;
  doc["suppressed"] = suppressed;
  mqttPublishJson(TOPIC_FIRE_STATE, doc, true);
}

// Chỉ số đang vượt ngưỡng báo cháy (nhiệt độ chỉ tính khi DHT11 đã đọc được)
static bool overThreshold() {
  float temp = envGetTemp();
  return envGetGas() >= GAS_FIRE || (!isnan(temp) && temp >= TEMP_FIRE);
}

void fireInit() {
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_ALARM, OUTPUT);
  pinMode(PIN_FIRE_BTN, INPUT);   // nút Grove có sẵn điện trở, HIGH khi nhấn
  pinMode(PIN_IR, INPUT);
  digitalWrite(PIN_BUZZER, LOW);
  digitalWrite(PIN_LED_ALARM, LOW);
}

void fireLoop() {
  bool over = overThreshold();
  if (suppressed && !over) {
    suppressed = false;
  }

  buttonPressed = (digitalRead(PIN_FIRE_BTN) == HIGH);
  irDetected = (digitalRead(PIN_IR) == LOW);

  // Nút nhấn và IR luôn báo được; chỉ số cao thì không báo lại khi vừa tắt từ web (suppressed)
  if (!alarmOn && buttonPressed) {
    alarmOn = true;
    alarmCause = "button";
  } else if (!alarmOn && irDetected) {
    alarmOn = true;
    alarmCause = "ir";
  } else if (!alarmOn && !suppressed && over) {
    alarmOn = true;
    alarmCause = (envGetGas() >= GAS_FIRE) ? "gas" : "temp";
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

  if (alarmOn != prevAlarm || sirenEnabled != prevSiren || buttonPressed != prevBtn || suppressed != prevSuppressed) {
    prevAlarm = alarmOn;
    prevSiren = sirenEnabled;
    prevBtn = buttonPressed;
    prevSuppressed = suppressed;
    publishFireState();
  }
}

void fireHandleCommand(const String& topic, JsonDocument& doc) {
  if (topic == TOPIC_CMD_FIRE && doc["alarm"].is<bool>()) {
    if (!doc["alarm"].as<bool>()) {
      alarmOn = false;
      buttonPressed = false;
      suppressed = overThreshold();
      alarmCause = "";
      publishFireState();
    }
  } else if (topic == TOPIC_CMD_SIREN && doc["enabled"].is<bool>()) {
    sirenEnabled = doc["enabled"].as<bool>();
    publishFireState();
  }
}

bool fireIsAlarmOn() {
  return alarmOn;
}
