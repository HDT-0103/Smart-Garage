#include "parking_feature.h"
#include <Arduino.h>
#include <ArduinoJson.h>
#include "config.h"
#include "topics.h"
#include "../../core/mqtt_client.h"

struct ParkingSlotPin {
  const char* id;
  int pin;
  bool occupied;
  bool initialized;
};

// Danh sách các ô đỗ có gắn cảm biến thật (thêm ô mới chỉ cần thêm 1 dòng tại đây)
static ParkingSlotPin slots[] = {
  { "A1", PIN_HALL_A1, false, false },
  { "A2", PIN_HALL_A2, false, false },
};

static unsigned long lastParkingCheck = 0;

static void publishSlotState(const ParkingSlotPin& slot) {
  JsonDocument doc;
  doc["occupied"] = slot.occupied;
  doc["field"] = slot.occupied ? FIELD_CAR_UT : FIELD_EMPTY_UT;

  mqttPublishJson(topicSlot(slot.id).c_str(), doc, true);
}

void parkingPublishState() {
  for (const auto& slot : slots) {
    publishSlotState(slot);
  }
}

void parkingInit() {
  for (auto& slot : slots) {
    pinMode(slot.pin, INPUT); // module Grove có sẵn điện trở kéo lên
  }
}

void parkingLoop() {
  unsigned long now = millis();
  if (now - lastParkingCheck < PARKING_INTERVAL_MS) return;
  lastParkingCheck = now;

  for (auto& slot : slots) {
    // Grove Hall xuống LOW khi có nam châm (xe đỗ). Nếu module ngược mức, đổi LOW thành HIGH.
    bool detected = (digitalRead(slot.pin) == LOW);

    if (!slot.initialized || detected != slot.occupied) {
      slot.occupied = detected;
      slot.initialized = true;
      publishSlotState(slot);
      Serial.printf("[PARKING] Ô %s -> %s\n", slot.id, slot.occupied ? "CÓ XE" : "TRỐNG");
    }
  }
}
