#pragma once
#include <Arduino.h>

// Toàn bộ MQTT topic của mạch - giữ đồng bộ với backend/src/config/topics.js
// Thầy hỏi "ESP32 gửi/nhận topic nào?" -> chỉ cần mở file này.

// ==================== ESP32 -> Backend (publish) ====================
#define TOPIC_ENV             "garage/env"          // { temp, hum, gas, air }  (gas, air: ADC 0..4095)
#define TOPIC_FAN_STATE       "garage/fan/state"    // { on, mode }
#define TOPIC_FIRE_STATE      "garage/fire/state"   // { alarm, cause: gas|temp|ir, siren, suppressed }

// Topic có mã ô / mã thiết bị
inline String topicSlot(const char* slotId)      { return String("garage/slot/") + slotId; }            // { occupied, field }
inline String topicMotion(const char* slotId)    { return String("garage/motion/") + slotId; }          // { distance }
inline String topicLightState(const char* slotId){ return String("garage/light/") + slotId + "/state"; } // { on, mode }
inline String topicDeviceStatus(const char* id)  { return String("garage/device/") + id + "/status"; }  // "online" | "offline" (Last Will)

// ==================== Backend -> ESP32 (subscribe) ====================
#define TOPIC_CMD_ALL          "garage/cmd/#"
#define TOPIC_CMD_FAN          "garage/cmd/fan"        // { on } | { mode }
#define TOPIC_CMD_FIRE         "garage/cmd/fire"       // { alarm: false }
#define TOPIC_CMD_SIREN        "garage/cmd/siren"      // { enabled }
#define TOPIC_CMD_LIGHT_ALL    "garage/cmd/light/all"  // { mode } | { mode: "manual", on }
#define TOPIC_CMD_LIGHT_PREFIX "garage/cmd/light/"     // + mã ô, vd garage/cmd/light/A1
#define TOPIC_CMD_CONFIG       "garage/cmd/config"     // cập nhật ngưỡng từ tab Cài đặt
