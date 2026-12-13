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
  bool candidate;
  unsigned int stableReads;
};

// Danh sách các ô đỗ có gắn cảm biến thật (thêm ô mới chỉ cần thêm 1 dòng tại đây)
static ParkingSlotPin slots[] = {
  { "A1", PIN_HALL_A1, false, false, false, 0 },
  { "A2", PIN_HALL_A2, false, false, false, 0 },
};

static constexpr unsigned int HALL_STABLE_READS = 4;
static unsigned long lastParkingCheck = 0;

static void publishSlotState(const ParkingSlotPin& slot) {
  JsonDocument doc;
  doc["occupied"] = slot.occupied;
  doc["field"] = slot.occupied ? FIELD_CAR_UT : FIELD_EMPTY_UT;

  mqttPublishJson(topicSlot(slot.id).c_str(), doc, true);
}

void parkingPublishState() {
  for (const auto& slot : slots) {
    if (slot.initialized) publishSlotState(slot);
  }
}

void parkingInit() {
  for (auto& slot : slots) {
    pinMode(slot.pin, INPUT_PULLUP);
  }
}

void parkingLoop() {
  unsigned long now = millis();
  if (now - lastParkingCheck < PARKING_INTERVAL_MS) return;
  lastParkingCheck = now;

  for (auto& slot : slots) {
    // Grove Hall xuống LOW khi có nam châm (xe đỗ). Nếu module ngược mức, đổi LOW thành HIGH.
    bool detected = (digitalRead(slot.pin) == LOW);

    if (detected != slot.candidate) {
      slot.candidate = detected;
      slot.stableReads = 1;
    } else if (slot.stableReads < HALL_STABLE_READS) {
      ++slot.stableReads;
    }

    if (slot.stableReads >= HALL_STABLE_READS && (!slot.initialized || detected != slot.occupied)) {
      slot.occupied = detected;
      slot.initialized = true;
      publishSlotState(slot);
      Serial.printf("[PARKING] Ô %s -> %s\n", slot.id, slot.occupied ? "CÓ XE" : "TRỐNG");
    }
  }
}
