#pragma once

// ==================== BẬT/TẮT TÍNH NĂNG THEO MẠCH ====================
// Nếu chỉ dùng 1 ESP32 cho toàn bộ mô hình: giữ cả 5 = 1.
// Nếu tách ESP32 trung tâm (main) và ESP32 bãi xe (lotAB): bật/tắt tương ứng.
#define FEATURE_ENV_ENABLED       1
#define FEATURE_FIRE_ENABLED      1
#define FEATURE_FAN_ENABLED       1
#define FEATURE_PARKING_ENABLED   1
#define FEATURE_LIGHTING_ENABLED  1

// Báo cháy và quạt cần số liệu gas/nhiệt độ từ tính năng môi trường
#if (FEATURE_FIRE_ENABLED || FEATURE_FAN_ENABLED) && !FEATURE_ENV_ENABLED
  #error "FEATURE_FIRE / FEATURE_FAN cần bật FEATURE_ENV_ENABLED"
#endif
// Quạt tự bật khi đang báo cháy
#if FEATURE_FAN_ENABLED && !FEATURE_FIRE_ENABLED
  #error "FEATURE_FAN cần bật FEATURE_FIRE_ENABLED"
#endif

// ==================== CHÂN GPIO (CHỈNH THEO SƠ ĐỒ MẠCH THỰC TẾ) ====================
// 1. Môi trường & Báo cháy & Quạt
constexpr int PIN_MQ2         = 34;  // Analog input (ADC1)
constexpr int PIN_DHT         = 4;   // DHT22 data
constexpr int PIN_FAN_RELAY   = 26;  // Relay / MOSFET điều khiển quạt hút
constexpr int PIN_BUZZER      = 27;  // Còi báo cháy
constexpr int PIN_LED_ALARM   = 25;  // Đèn LED đỏ báo cháy
constexpr int PIN_FIRE_BTN    = 33;  // Nút nhấn báo cháy tại chỗ (INPUT_PULLUP)

// 2. Bãi đỗ (mô hình thử trước với 2 ô A1, A2 - mở rộng thêm khi gắn thêm cảm biến)
constexpr int PIN_HALL_A1     = 14;  // Cảm biến Hall A3144 ô A1 (LOW khi có nam châm/xe)
constexpr int PIN_HALL_A2     = 12;  // Cảm biến Hall A3144 ô A2

// 3. Chiếu sáng tự động (HC-SR04 + LED khu A1)
constexpr int PIN_TRIG_A1     = 5;
constexpr int PIN_ECHO_A1     = 18;
constexpr int PIN_LED_LIGHT_A1 = 19;

// ==================== NGƯỠNG HỆ THỐNG (ĐỒNG BỘ VỚI src/config.js) ====================
constexpr int   GAS_FAN_ON      = 400;   // ppm: vượt mức này quạt tự bật
constexpr int   GAS_FAN_OFF     = 250;   // ppm: thấp hơn mức này quạt tự tắt
constexpr int   GAS_FIRE        = 800;   // ppm: vượt mức này kích hoạt báo cháy
constexpr float TEMP_FIRE       = 55.0;  // °C: vượt mức này kích hoạt báo cháy

constexpr int   LIGHT_DIST_CM   = 150;   // cm: gần hơn mức này coi là có chuyển động
constexpr unsigned long LIGHT_HOLD_MS = 8000; // ms: giữ đèn sáng sau chuyển động cuối

constexpr int   FIELD_EMPTY_UT  = 48;    // uT giả lập/chuẩn khi ô trống
constexpr int   FIELD_CAR_UT    = 135;   // uT khi có xe

// ==================== CHU KỲ ĐỌC CẢM BIẾN ====================
constexpr unsigned long ENV_INTERVAL_MS    = 2000;
constexpr unsigned long MOTION_INTERVAL_MS = 1000;
constexpr unsigned long PARKING_INTERVAL_MS = 300;
