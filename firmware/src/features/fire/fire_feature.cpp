#include "fire_feature.h"
#include "config.h"
#include "topics.h"
#include "../../core/mqtt_client.h"
#include "../environment/env_feature.h"

static bool alarmOn = false;
static bool sirenEnabled = true;
static bool buttonPressed = false;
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

void fireInit() {
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_ALARM, OUTPUT);
  pinMode(PIN_FIRE_BTN, INPUT_PULLUP);
  digitalWrite(PIN_BUZZER, LOW);
  digitalWrite(PIN_LED_ALARM, LOW);
}

void fireLoop() {
  int gas = envGetGas();
  float temp = envGetTemp();
  bool overThreshold = (gas >= GAS_FIRE) || (temp >= TEMP_FIRE);

  if (suppressed && !overThreshold) {
    suppressed = false;
  }

  buttonPressed = (digitalRead(PIN_FIRE_BTN) == LOW);

  if (!alarmOn && buttonPressed) {
    alarmOn = true;
    alarmCause = "button";
  } else if (!alarmOn && !suppressed && overThreshold) {
    alarmOn = true;
    alarmCause = (gas >= GAS_FIRE) ? "gas" : "temp";
  }

  // Điều khiển phần cứng còi & đèn nháy không chặn vòng lặp (non-blocking)
  digitalWrite(PIN_BUZZER, (alarmOn && sirenEnabled) ? HIGH : LOW);
  bool ledBlink = alarmOn && ((millis() / 300) % 2 == 0);
  digitalWrite(PIN_LED_ALARM, ledBlink ? HIGH : LOW);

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
      suppressed = (envGetGas() >= GAS_FIRE) || (envGetTemp() >= TEMP_FIRE);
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
