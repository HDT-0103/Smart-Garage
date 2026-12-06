#include "lighting_feature.h"
#include <Arduino.h>
#include "config.h"
#include "topics.h"
#include "../../core/mqtt_client.h"

struct LightZone {
  const char* id;
  int trigPin;
  int echoPin;
  int ledPin;
  bool autoMode;
  bool on;
  unsigned long holdUntil;
};

// Thêm khu vực đèn mới bằng cách thêm 1 dòng vào bảng dưới
static LightZone zones[] = {
  { "A1", PIN_TRIG_A1, PIN_ECHO_A1, PIN_LED_LIGHT_A1, true, false, 0 },
};

static unsigned long lastMotionCheck = 0;

static int measureDistanceCm(int trigPin, int echoPin) {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  // Timeout 25ms (~4m) để tránh treo vòng lặp loop()
  unsigned long duration = pulseIn(echoPin, HIGH, 25000);
  if (duration == 0) return 300;
  return static_cast<int>(duration * 0.034f / 2.0f);
}

static void publishLightState(const LightZone& z) {
  JsonDocument doc;
  doc["on"] = z.on;
  doc["mode"] = z.autoMode ? "auto" : "manual";

  mqttPublishJson(topicLightState(z.id).c_str(), doc, true);
}

static void applyZoneOutput(LightZone& z, bool newOn, bool forcePublish = false) {
  bool changed = (newOn != z.on);
  z.on = newOn;
  digitalWrite(z.ledPin, z.on ? HIGH : LOW);
  if (changed || forcePublish) publishLightState(z);
}

void lightingInit() {
  for (auto& z : zones) {
    pinMode(z.trigPin, OUTPUT);
    pinMode(z.echoPin, INPUT);
    pinMode(z.ledPin, OUTPUT);
    digitalWrite(z.ledPin, LOW);
  }
}

void lightingLoop() {
  unsigned long now = millis();
  if (now - lastMotionCheck < MOTION_INTERVAL_MS) return;
  lastMotionCheck = now;

  for (auto& z : zones) {
    int dist = measureDistanceCm(z.trigPin, z.echoPin);

    if (dist < LIGHT_DIST_CM) {
      z.holdUntil = now + LIGHT_HOLD_MS;
    }

    // Gửi khoảng cách mỗi lần đo để web hiện số đo trực tiếp
    JsonDocument motionDoc;
    motionDoc["distance"] = dist;
    mqttPublishJson(topicMotion(z.id).c_str(), motionDoc);

    if (z.autoMode) {
      bool shouldBeOn = (now < z.holdUntil);
      applyZoneOutput(z, shouldBeOn);
    }
  }
}

void lightingHandleCommand(const String& topic, JsonDocument& doc) {
  bool isAll = (topic == TOPIC_CMD_LIGHT_ALL);
  if (!isAll && !topic.startsWith(TOPIC_CMD_LIGHT_PREFIX)) return;

  String targetId = isAll ? "" : topic.substring(strlen(TOPIC_CMD_LIGHT_PREFIX));

  for (auto& z : zones) {
    if (!isAll && targetId != z.id) continue;

    if (doc["mode"].is<const char*>()) {
      z.autoMode = (String(doc["mode"].as<const char*>()) == "auto");
    }
    if (doc["on"].is<bool>()) {
      z.autoMode = false;
      applyZoneOutput(z, doc["on"].as<bool>(), true);
    } else {
      bool targetOn = z.autoMode ? (millis() < z.holdUntil) : z.on;
      applyZoneOutput(z, targetOn, true);
    }
  }
}
