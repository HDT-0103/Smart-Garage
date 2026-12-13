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

// ==================== CHÂN GPIO (ESP32 DevKit V1 - nhóm 16) ====================
// Chỉ dùng ADC1 (GPIO 32-39) cho cảm biến analog vì ADC2 không đọc được khi bật WiFi.
// 1. Môi trường
constexpr int PIN_MQ2         = 35;  // MQ-2 khí gas, analog (ADC1, chỉ nhập)
constexpr int PIN_MQ135       = 34;  // MQ-135 chất lượng không khí, analog (ADC1, chỉ nhập)
constexpr int PIN_DHT         = 4;   // DHT11 nhiệt độ, độ ẩm
constexpr int DHT_TYPE        = 11;  // DHT11 (đổi thành 22 nếu dùng DHT22)

// 2. Báo cháy và quạt
constexpr int PIN_IR          = 32;  // A0 của cảm biến hồng ngoại, ADC1
constexpr int PIN_LED_ALARM   = 26;  // LED đỏ báo cháy (nhấp nháy)
constexpr int PIN_BUZZER      = 27;  // Còi báo cháy
constexpr int PIN_FAN         = 14;  // Transistor điều khiển quạt hút, HIGH = bật

// 3. Bãi đỗ (2 ô)
constexpr int PIN_HALL_A1     = 16;  // Grove Hall ô 1, LOW khi có nam châm dưới xe
constexpr int PIN_HALL_A2     = 17;  // Grove Hall ô 2

// 4. Chiếu sáng tự động
constexpr int PIN_ULTRASONIC  = 18;  // Grove Ultrasonic: một chân SIG vừa phát vừa nhận
constexpr int PIN_LED_LIGHT   = 25;  // LED vàng chiếu sáng

// ==================== NGƯỠNG (ĐỒNG BỘ VỚI backend/src/config/thresholds.js VÀ src/config.js) ====================
// MQ-2 / MQ-135 là giá trị ADC thô 0..4095 (ADC 12 bit), KHÔNG phải ppm.
// Dùng biến toàn cục (khởi tạo từ giá trị mặc định) để có thể cập nhật từ tab Cài đặt trên Web.
inline int   GAS_FAN_ON      = 1600;  // MQ-2 từ mức này: bật quạt
inline int   AIR_FAN_ON      = 1600;  // MQ-135 từ mức này: bật quạt
inline int   GAS_FAN_OFF     = 1200;  // quạt tắt khi MQ-2 VÀ MQ-135 đều <= 1200 (độ trễ ngưỡng)
inline int   AIR_FAN_OFF     = 1200;
inline int   GAS_FIRE        = 2800;  // MQ-2 từ mức này: báo cháy
inline float TEMP_FIRE       = 55.0;  // °C: từ mức này báo cháy
constexpr int IR_FIRE_ADC     = -1;   // -1: đo hiệu chuẩn, chưa kích báo cháy từ IR
constexpr bool IR_FIRE_ON_HIGH = true; // Chọn chiều so sánh sau khi đo A0
constexpr unsigned long IR_SAMPLE_MS = 250;

constexpr int   LIGHT_MIN_CM    = 2;     // cm: gần hơn coi là đo lỗi
constexpr int   LIGHT_DIST_CM   = 20;    // cm: vật trong 2..20 cm coi là có người/xe
inline unsigned long LIGHT_HOLD_MS = 3000; // ms: giữ đèn sáng 3 giây sau lần phát hiện cuối

constexpr int   FIELD_EMPTY_UT  = 48;    // giá trị hiển thị trên web khi ô trống (Hall chỉ cho có/không)
constexpr int   FIELD_CAR_UT    = 135;   // giá trị hiển thị khi có xe

constexpr unsigned long ALARM_BLINK_MS = 500; // LED đỏ đổi trạng thái mỗi 500 ms

// ==================== CHU KỲ ĐỌC CẢM BIẾN ====================
constexpr unsigned long GAS_INTERVAL_MS     = 200;   // đọc MQ-2, MQ-135 (nhanh để báo cháy kịp)
constexpr unsigned long ENV_INTERVAL_MS     = 2000;  // đọc DHT11 (cần >= 1 giây) và gửi lên MQTT
constexpr unsigned long MOTION_INTERVAL_MS  = 200;   // đo siêu âm
constexpr unsigned long MOTION_PUBLISH_MS   = 1000;  // gửi khoảng cách lên MQTT
constexpr unsigned long PARKING_INTERVAL_MS = 300;
