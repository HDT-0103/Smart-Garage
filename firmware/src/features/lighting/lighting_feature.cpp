#include "lighting_feature.h"
#include <Arduino.h>
#include "config.h"
#include "topics.h"
#include "../../core/mqtt_client.h"

struct LightZone {
  const char* id;
  int sigPin;   // Grove Ultrasonic dùng chung một chân SIG để phát và nhận
  int ledPin;
  bool autoMode;
  bool on;
  unsigned long holdUntil;
};

// Thêm khu vực đèn mới bằng cách thêm 1 dòng vào bảng dưới
static LightZone zones[] = {
  { "A1", PIN_ULTRASONIC, PIN_LED_LIGHT, true, false, 0 },
};

static unsigned long lastMotionCheck = 0;
static unsigned long lastMotionPublish = 0;

// Trả về khoảng cách (cm), -1 nếu không nhận được phản hồi
static float measureDistanceCm(int sigPin) {
  // Phát xung kích hoạt 10 µs
  pinMode(sigPin, OUTPUT);
  digitalWrite(sigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(sigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(sigPin, LOW);

  // Chuyển chân sang nhận, chờ tối đa 25 ms (~4 m) để không treo vòng lặp
  pinMode(sigPin, INPUT);
  unsigned long duration = pulseIn(sigPin, HIGH, 25000);
  if (duration == 0) return -1;

  // Âm thanh đi 0.0343 cm/µs, chia 2 vì sóng đi tới vật rồi phản xạ về
  return duration * 0.0343f / 2.0f;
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

void lightingPublishState() {
  for (const auto& z : zones) {
    publishLightState(z);
  }
}

void lightingInit() {
  for (auto& z : zones) {
    pinMode(z.ledPin, OUTPUT);
    digitalWrite(z.ledPin, LOW);
  }
}

void lightingLoop() {
  unsigned long now = millis();
  if (now - lastMotionCheck < MOTION_INTERVAL_MS) return;
  lastMotionCheck = now;

  bool publish = (now - lastMotionPublish >= MOTION_PUBLISH_MS);
  if (publish) lastMotionPublish = now;

  for (auto& z : zones) {
    float dist = measureDistanceCm(z.sigPin);

    if (dist >= LIGHT_MIN_CM && dist <= LIGHT_DIST_CM) {
      z.holdUntil = now + LIGHT_HOLD_MS;
    }

    // Gửi khoảng cách (mỗi MOTION_PUBLISH_MS) để web hiện số đo trực tiếp; bỏ qua lần đo lỗi
    if (publish && dist >= 0) {
      JsonDocument motionDoc;
      motionDoc["distance"] = static_cast<int>(dist);
      mqttPublishJson(topicMotion(z.id).c_str(), motionDoc);
    }

    if (z.autoMode) {
      bool shouldBeOn = ((long)(z.holdUntil - now) > 0);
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
      bool targetOn = z.autoMode ? ((long)(z.holdUntil - millis()) > 0) : z.on;
      applyZoneOutput(z, targetOn, true);
    }
  }
}
