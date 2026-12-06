#include "fan_feature.h"
#include "config.h"
#include "topics.h"
#include "../../core/mqtt_client.h"
#include "../environment/env_feature.h"
#include "../fire/fire_feature.h"

static bool fanOn = false;
static bool fanAuto = true;
static bool prevFanOn = false;
static bool prevFanAuto = true;

static void publishFanState() {
  JsonDocument doc;
  doc["on"] = fanOn;
  doc["mode"] = fanAuto ? "auto" : "manual";
  mqttPublishJson(TOPIC_FAN_STATE, doc, true);
}

void fanInit() {
  pinMode(PIN_FAN, OUTPUT);
  digitalWrite(PIN_FAN, LOW);
}

void fanLoop() {
  if (fanAuto) {
    int gas = envGetGas();
    int air = envGetAir();
    bool fire = fireIsAlarmOn();

    if (!fanOn && (fire || gas >= GAS_FAN_ON || air >= AIR_FAN_ON)) {
      fanOn = true;
    } else if (fanOn && !fire && gas <= GAS_FAN_OFF && air <= AIR_FAN_OFF) {
      fanOn = false;
    }
  }

  digitalWrite(PIN_FAN, fanOn ? HIGH : LOW);

  if (fanOn != prevFanOn || fanAuto != prevFanAuto) {
    prevFanOn = fanOn;
    prevFanAuto = fanAuto;
    publishFanState();
  }
}

void fanHandleCommand(const String& topic, JsonDocument& doc) {
  if (topic != TOPIC_CMD_FAN) return;

  if (doc["mode"].is<const char*>()) {
    fanAuto = (String(doc["mode"].as<const char*>()) == "auto");
  }
  if (doc["on"].is<bool>()) {
    fanAuto = false;
    fanOn = doc["on"].as<bool>();
  }
  publishFanState();
}
