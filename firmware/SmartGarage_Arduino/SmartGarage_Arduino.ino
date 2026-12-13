/**
 * ============================================================================
 *  SMART GARAGE - CODE ESP32 ĐẦY ĐỦ (DÙNG CHO ARDUINO IDE)
 *  Nhóm 16 - Lớp 24C11 | ĐH KHTN ĐHQG-HCM
 * ============================================================================
 *
 *  HƯỚNG DẪN NẠP CODE BẰNG ARDUINO I D E :
 *  1. Cài board ESP32 (Boards Manager -> tìm "esp32" by Espressif Systems),
 *     chọn board: "ESP32 Dev Module".
 *  2. Cài 3 thư viện trong Library Manager:
 *     - PubSubClient (by Nick O'Leary)
 *     - ArduinoJson (by Benoit Blanchon, phiên bản >= 7.0)
 *     - DHT sensor library (by Adafruit) + Adafruit Unified Sensor
 *  3. Sửa thông tin WiFi và MQTT Broker ở Phần 1 bên dưới.
 *  4. Bấm Upload (nếu báo "Connecting..." thì giữ nút BOOT trên ESP32 2 giây).
 *  5. Mở Serial Monitor ở tốc độ 115200 baud để xem log.
 * ============================================================================
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <DHT.h>

// ============================================================================
// 1. CẤU HÌNH WIFI & MQTT BROKER (SỬA PHẦN NÀY TRƯỚC KHI NẠP)
// ============================================================================
const char *WIFI_SSID = "YOUR_WIFI_NAME";
const char *WIFI_PASS = "YOUR_WIFI_PASSWORD";

// Cách 1 - Demo mạng LAN bằng Mosquitto trên laptop:
//   MQTT_USE_TLS = 0, MQTT_HOST = IP laptop (xem bằng ipconfig), MQTT_PORT = 1883
// Cách 2 - Chạy qua mạng bằng HiveMQ Cloud:
//   MQTT_USE_TLS = 1, MQTT_HOST = "xxxx.s1.eu.hivemq.cloud", MQTT_PORT = 8883
#define MQTT_USE_TLS 0
const char *MQTT_HOST = "192.168.1.10";
const int MQTT_PORT = 1883;
const char *MQTT_USER = "";
const char *MQTT_PASS = "";

// Tên thiết bị trên Web Dashboard ("main", "lotAB" hoặc "lotCD")
const char *DEVICE_ID = "main";

// ============================================================================
// 2. MAPPING CHÂN GPIO (THEO FILE Mapping chân IoT.xlsx - ESP32 DevKit V1)
//    Lưu ý: Chỉ dùng ADC1 (GPIO 32-39) cho MQ-2/MQ-135 vì ADC2 bị khóa khi bật WiFi.
// ============================================================================
// Bãi đỗ xe (2 ô A1, A2)
const int PIN_HALL_1 = 16; // Cảm biến từ trường Grove Hall ô A1 (LOW = có xe)
const int PIN_HALL_2 = 17; // Cảm biến từ trường Grove Hall ô A2 (LOW = có xe)

// Chiếu sáng tự động (khu A1)
const int PIN_ULTRASONIC = 18; // Grove Ultrasonic 1 chân SIG (vừa phát vừa nhận)
const int PIN_LED_YELLOW = 25; // LED vàng chiếu sáng (qua trở 220 Ohm, HIGH = sáng)

// Môi trường (DHT11 + MQ-2 + MQ-135)
const int PIN_DHT11 = 4;  // DHT11 nhiệt độ & độ ẩm (cần trở kéo lên 4.7k-10k lên 3V3)
const int PIN_MQ135 = 34; // MQ-135 chất lượng không khí (ADC1, qua cầu phân áp 1k/2k)
const int PIN_MQ2 = 35;   // MQ-2 khí gas (ADC1, qua cầu phân áp 1k/2k)

// An toàn báo cháy & Quạt hút
const int PIN_IR_FLAME = 32; // A0 của cảm biến hồng ngoại, ADC1
const int PIN_LED_RED = 26;  // LED đỏ cảnh báo cháy (qua trở 220 Ohm, nháy 500ms)
const int PIN_BUZZER = 27;   // Còi Active Buzzer (HIGH = kêu)
const int PIN_FAN = 14;      // Quạt 5V kích qua Transistor NPN (HIGH = quay)

// ============================================================================
// 3. NGƯỠNG HOẠT ĐỘNG (ĐỒNG BỘ VỚI WEB DASHBOARD)
//    MQ-2 và MQ-135 dùng giá trị ADC thô 12-bit (0..4095).
//    Các giá trị này có thể được cập nhật từ xa qua tab Cài đặt trên Web.
// ============================================================================
int gasFanOn = 1600;               // MQ-2 >= 1600 -> bật quạt
int gasFanOff = 1200;              // MQ-2 <= 1200 (và MQ-135 <= 1200) -> tắt quạt
int gasFire = 2800;                // MQ-2 >= 2800 -> báo cháy
int airFanOn = 1600;               // MQ-135 >= 1600 -> bật quạt
int airFanOff = 1200;              // MQ-135 <= 1200 -> tắt quạt
float tempFire = 55.0f;            // Nhiệt độ >= 55°C -> báo cháy
const int IR_FIRE_ADC = -1;        // -1: đo hiệu chuẩn, chưa kích báo cháy từ IR
const bool IR_FIRE_ON_HIGH = true; // Chọn chiều so sánh sau khi đo A0
const unsigned long IR_SAMPLE_MS = 250;

const int LIGHT_MIN_CM = 2;       // Dưới 2cm coi là nhiễu
const int LIGHT_MAX_CM = 20;      // Trong 2..20 cm -> có người/xe đến gần
unsigned long lightHoldMs = 3000; // Giữ đèn sáng 3 giây sau khi hết chuyển động

// Ngưỡng chỉ dùng để in cảnh báo trên Serial (giống tab Cài đặt trên Web), không điều khiển thiết bị
const float TEMP_WARN = 40.0f; // Nhiệt độ >= 40°C -> cảnh báo nhiệt cao
const float HUM_LOW = 40.0f;   // Độ ẩm dễ chịu 40..75 %
const float HUM_HIGH = 75.0f;

// Báo cáo trạng thái trên Serial Monitor
const bool IN_BAO_CAO = true;                  // false: tắt báo cáo định kỳ (log sự kiện vẫn in)
const unsigned long REPORT_INTERVAL_MS = 2000; // In báo cáo mỗi 2 giây

const int FIELD_EMPTY_UT = 48; // Giá trị hiển thị trên Web khi ô trống
const int FIELD_CAR_UT = 135;  // Giá trị hiển thị trên Web khi có xe

// Chu kỳ đọc cảm biến (ms) - dùng millis() để không làm treo vòng lặp
const unsigned long GAS_INTERVAL_MS = 200;
const unsigned long ENV_INTERVAL_MS = 2000;
const unsigned long MOTION_INTERVAL_MS = 200;
const unsigned long MOTION_PUBLISH_MS = 1000;
const unsigned long PARKING_INTERVAL_MS = 300;
// Chống chập chờn: mức đọc phải giống nhau HALL_STABLE_READS lần liên tiếp (4 x 300ms = 1,2 giây) mới đổi trạng thái ô
const int HALL_STABLE_READS = 4;
const unsigned long ALARM_BLINK_MS = 500;

// ============================================================================
// 4. ĐỐI TƯỢNG & BIẾN TRẠNG THÁI
// ============================================================================
#if MQTT_USE_TLS
WiFiClientSecure netClient;
#else
WiFiClient netClient;
#endif
PubSubClient mqtt(netClient);
DHT dht(PIN_DHT11, DHT11);

// Thời điểm lần cuối chạy từng tác vụ
unsigned long lastWifiTry = 0;
unsigned long lastMqttTry = 0;
unsigned long lastGasRead = 0;
unsigned long lastEnvRead = 0;
unsigned long lastMotionCheck = 0;
unsigned long lastMotionSend = 0;
unsigned long lastParkCheck = 0;
unsigned long lastBlink = 0;

// Môi trường
float currentTemp = NAN;
float currentHum = NAN;
int currentGas = 0;
int currentAir = 0;

// Bãi đỗ (2 ô thật: A1, A2)
bool slotA1Occupied = false;
bool slotA2Occupied = false;
bool slotInitialized = false;
int hallCount1 = 0, hallCount2 = 0; // số lần liên tiếp đọc khác trạng thái hiện tại

// Chiếu sáng khu A1
bool lightAuto = true;
bool lightOn = false;
unsigned long lightHoldUntil = 0;

// Quạt hút
bool fanAuto = true;
bool fanOn = false;

// Báo cháy
bool alarmOn = false;
bool sirenEnabled = true;
bool suppressed = false; // Đã tắt từ Web nhưng gas/nhiệt vẫn còn cao
bool redLedState = false;
String alarmCause = "";
bool irNow = false; // IR đang phát hiện lửa (chỉ có ý nghĩa khi đã hiệu chuẩn IR_FIRE_ADC)

// Giá trị phục vụ báo cáo trên Serial
int currentIr = -1;       // ADC đọc từ IR gần nhất
float currentDist = -1;   // Khoảng cách siêu âm gần nhất (cm), -1 = không nhận được phản hồi
bool dhtLoi = false;      // Lần đọc DHT11 gần nhất bị lỗi
unsigned long lastReport = 0;

// ============================================================================
// 5. HÀM GỬI DỮ LIỆU MQTT
// ============================================================================
void guiJson(const char *topic, JsonDocument &doc, bool retain = false)
{
  if (!mqtt.connected())
    return;
  char buffer[256];
  serializeJson(doc, buffer, sizeof(buffer));
  mqtt.publish(topic, buffer, retain);
}

void guiTrangThaiO(const char *slotId, bool coXe)
{
  JsonDocument doc;
  doc["occupied"] = coXe;
  doc["field"] = coXe ? FIELD_CAR_UT : FIELD_EMPTY_UT;
  String topic = String("garage/slot/") + slotId;
  guiJson(topic.c_str(), doc, true);
}

void guiTrangThaiDen()
{
  JsonDocument doc;
  doc["on"] = lightOn;
  doc["mode"] = lightAuto ? "auto" : "manual";
  guiJson("garage/light/A1/state", doc, true);
}

void guiTrangThaiQuat()
{
  JsonDocument doc;
  doc["on"] = fanOn;
  doc["mode"] = fanAuto ? "auto" : "manual";
  guiJson("garage/fan/state", doc, true);
}

void guiTrangThaiBaoChay()
{
  JsonDocument doc;
  doc["alarm"] = alarmOn;
  doc["cause"] = alarmOn ? alarmCause : "";
  doc["siren"] = sirenEnabled;
  doc["suppressed"] = suppressed;
  guiJson("garage/fire/state", doc, true);
}

void guiTrangThaiBanDau()
{
  guiTrangThaiO("A1", slotA1Occupied);
  guiTrangThaiO("A2", slotA2Occupied);
  guiTrangThaiDen();
  guiTrangThaiQuat();
  guiTrangThaiBaoChay();
}

// ============================================================================
// 6. KẾT NỐI WIFI & NHẬN LỆNH TỪ WEB QUA MQTT
// ============================================================================
bool dangVuotNguongChay()
{
  bool gasCao = (currentGas >= gasFire);
  bool nhietCao = (!isnan(currentTemp) && currentTemp >= tempFire);
  return gasCao || nhietCao;
}

void nhanLenhMqtt(char *topicPtr, byte *payload, unsigned int length)
{
  String topic(topicPtr);
  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, payload, length);
  if (err)
  {
    Serial.print("[MQTT] Lỗi đọc JSON: ");
    Serial.println(err.c_str());
    return;
  }
  Serial.printf("[LỆNH WEB] %s: %.*s\n", topicPtr, (int)length, (const char *)payload);

  // 1) Lệnh bật/tắt quạt hoặc chuyển auto/manual
  if (topic == "garage/cmd/fan")
  {
    if (doc["mode"].is<const char *>())
    {
      fanAuto = (String(doc["mode"].as<const char *>()) == "auto");
    }
    if (doc["on"].is<bool>())
    {
      fanAuto = false;
      fanOn = doc["on"].as<bool>();
    }
    digitalWrite(PIN_FAN, fanOn ? HIGH : LOW);
    guiTrangThaiQuat();
    return;
  }

  // 2) Lệnh tắt báo cháy từ Web (sau khi nhập mã PIN)
  if (topic == "garage/cmd/fire")
  {
    if (doc["alarm"].is<bool>() && doc["alarm"].as<bool>() == false)
    {
      alarmOn = false;
      suppressed = dangVuotNguongChay();
      alarmCause = "";
      guiTrangThaiBaoChay();
      Serial.println("[BÁO CHÁY] Đã TẮT từ Web: tắt còi, tắt LED đỏ");
      if (suppressed)
        Serial.println("  -> Gas/nhiệt vẫn trên ngưỡng cháy: tạm ngưng báo lại cho tới khi chỉ số về bình thường (IR vẫn báo được)");
    }
    return;
  }

  // 3) Lệnh tắt/mở còi báo động từ Web
  if (topic == "garage/cmd/siren")
  {
    if (doc["enabled"].is<bool>())
    {
      sirenEnabled = doc["enabled"].as<bool>();
      guiTrangThaiBaoChay();
    }
    return;
  }

  // 4) Lệnh bật/tắt đèn A1 hoặc toàn bộ đèn
  if (topic == "garage/cmd/light/A1" || topic == "garage/cmd/light/all")
  {
    if (doc["mode"].is<const char *>())
    {
      lightAuto = (String(doc["mode"].as<const char *>()) == "auto");
    }
    if (doc["on"].is<bool>())
    {
      lightAuto = false;
      lightOn = doc["on"].as<bool>();
    }
    else if (lightAuto)
    {
      lightOn = ((long)(lightHoldUntil - millis()) > 0);
    }
    digitalWrite(PIN_LED_YELLOW, lightOn ? HIGH : LOW);
    guiTrangThaiDen();
    return;
  }

  // 5) Cập nhật ngưỡng khi người dùng bấm Lưu trong tab Cài đặt trên Web
  if (topic == "garage/cmd/config")
  {
    if (doc["gasFanOn"].is<int>())
      gasFanOn = doc["gasFanOn"].as<int>();
    if (doc["gasFanOff"].is<int>())
      gasFanOff = doc["gasFanOff"].as<int>();
    if (doc["gasFire"].is<int>())
      gasFire = doc["gasFire"].as<int>();
    if (doc["airFanOn"].is<int>())
      airFanOn = doc["airFanOn"].as<int>();
    if (doc["airFanOff"].is<int>())
      airFanOff = doc["airFanOff"].as<int>();
    if (doc["tempFire"].is<float>())
      tempFire = doc["tempFire"].as<float>();
    if (doc["lightHoldMs"].is<unsigned long>())
      lightHoldMs = doc["lightHoldMs"].as<unsigned long>();
    Serial.println("[CONFIG] Đã cập nhật ngưỡng mới từ Web!");
  }
}

void duyTriKetNoiMang()
{
  unsigned long now = millis();

  // Tự nối lại WiFi mỗi 5 giây nếu bị rớt
  if (WiFi.status() != WL_CONNECTED)
  {
    if (now - lastWifiTry >= 5000)
    {
      lastWifiTry = now;
      Serial.println("[WiFi] Đang kết nối lại...");
      WiFi.disconnect();
      WiFi.begin(WIFI_SSID, WIFI_PASS);
    }
    return;
  }

  // Tự nối lại MQTT mỗi 3 giây nếu bị rớt
  if (!mqtt.connected())
  {
    if (now - lastMqttTry >= 3000)
    {
      lastMqttTry = now;
      String statusTopic = String("garage/device/") + DEVICE_ID + "/status";
      String clientId = String("smart-garage-") + DEVICE_ID;

      // Đăng ký Last Will: nếu ESP32 mất điện/rớt mạng, broker tự gửi "offline"
      bool ok = (strlen(MQTT_USER) > 0)
                    ? mqtt.connect(clientId.c_str(), MQTT_USER, MQTT_PASS, statusTopic.c_str(), 1, true, "offline")
                    : mqtt.connect(clientId.c_str(), statusTopic.c_str(), 1, true, "offline");

      if (ok)
      {
        Serial.println("[MQTT] Kết nối thành công!");
        mqtt.publish(statusTopic.c_str(), "online", true);
        mqtt.subscribe("garage/cmd/#");
        guiTrangThaiBanDau();
      }
      else
      {
        Serial.print("[MQTT] Kết nối thất bại, mã lỗi rc=");
        Serial.println(mqtt.state());
      }
    }
    return;
  }

  mqtt.loop();
}

// ============================================================================
// 7. CÁC TÍNH NĂNG CẢM BIẾN & ĐIỀU KHIỂN TẠI CHỖ (CHẠY KỂ CẢ KHI MẤT MẠNG)
// ============================================================================

// Tính năng 1: Giám sát bãi đỗ (2 cảm biến Grove Hall ở ô A1, A2)
void xuLyBaiDo()
{
  unsigned long now = millis();
  if (now - lastParkCheck < PARKING_INTERVAL_MS)
    return;
  lastParkCheck = now;

  // Grove Hall xuất mức LOW khi có nam châm (xe đỗ). Nếu ngược lại thì đổi LOW thành HIGH.
  bool a1Raw = (digitalRead(PIN_HALL_1) == LOW);
  bool a2Raw = (digitalRead(PIN_HALL_2) == LOW);

  // Chỉ nhận trạng thái mới khi đã ổn định đủ số lần đọc liên tiếp, bỏ qua nhiễu thoáng qua
  hallCount1 = (a1Raw != slotA1Occupied) ? hallCount1 + 1 : 0;
  hallCount2 = (a2Raw != slotA2Occupied) ? hallCount2 + 1 : 0;
  bool a1Now = (slotInitialized && hallCount1 < HALL_STABLE_READS) ? slotA1Occupied : a1Raw;
  bool a2Now = (slotInitialized && hallCount2 < HALL_STABLE_READS) ? slotA2Occupied : a2Raw;
  if (a1Now != slotA1Occupied) hallCount1 = 0;
  if (a2Now != slotA2Occupied) hallCount2 = 0;

  if (!slotInitialized || a1Now != slotA1Occupied)
  {
    slotA1Occupied = a1Now;
    guiTrangThaiO("A1", slotA1Occupied);
    Serial.printf("[BÃI ĐỖ] Ô A1 -> %s\n", slotA1Occupied ? "CÓ XE" : "TRỐNG");
  }

  if (!slotInitialized || a2Now != slotA2Occupied)
  {
    slotA2Occupied = a2Now;
    guiTrangThaiO("A2", slotA2Occupied);
    Serial.printf("[BÃI ĐỖ] Ô A2 -> %s\n", slotA2Occupied ? "CÓ XE" : "TRỐNG");
  }

  slotInitialized = true;
}

// Đo khoảng cách (cm) bằng cảm biến siêu âm Grove 1 dây SIG
float doKhoangCachCm()
{
  pinMode(PIN_ULTRASONIC, OUTPUT);
  digitalWrite(PIN_ULTRASONIC, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_ULTRASONIC, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_ULTRASONIC, LOW);

  pinMode(PIN_ULTRASONIC, INPUT);
  unsigned long thoiGian = pulseIn(PIN_ULTRASONIC, HIGH, 25000); // Chờ tối đa 25ms (~4m)
  if (thoiGian == 0)
    return -1;
  return thoiGian * 0.0343f / 2.0f;
}

// Tính năng 2: Đèn LED vàng tự động theo cảm biến siêu âm
void xuLyDenTuDong()
{
  unsigned long now = millis();
  if (now - lastMotionCheck < MOTION_INTERVAL_MS)
    return;
  lastMotionCheck = now;

  float dist = doKhoangCachCm();
  currentDist = dist;
  if (dist >= LIGHT_MIN_CM && dist <= LIGHT_MAX_CM)
  {
    lightHoldUntil = now + lightHoldMs;
  }

  // Gửi khoảng cách lên Web mỗi 1 giây
  if (now - lastMotionSend >= MOTION_PUBLISH_MS)
  {
    lastMotionSend = now;
    if (dist >= 0)
    {
      JsonDocument doc;
      doc["distance"] = (int)dist;
      guiJson("garage/motion/A1", doc);
    }
  }

  // Ở chế độ tự động thì bật/tắt đèn theo thời gian giữ sáng
  if (lightAuto)
  {
    bool nenBat = ((long)(lightHoldUntil - now) > 0);
    if (nenBat != lightOn)
    {
      lightOn = nenBat;
      digitalWrite(PIN_LED_YELLOW, lightOn ? HIGH : LOW);
      guiTrangThaiDen();
      if (lightOn)
        Serial.printf("[ĐÈN A1] BẬT tự động: có vật cách %.1f cm (vùng bật %d..%d cm)\n", dist, LIGHT_MIN_CM, LIGHT_MAX_CM);
      else
        Serial.printf("[ĐÈN A1] TẮT tự động: %lu ms không còn vật trong vùng đo\n", lightHoldMs);
    }
  }
}

// Tính năng 3a: Đọc nhiệt độ, độ ẩm (DHT11), khí gas (MQ-2), không khí (MQ-135)
void xuLyMoiTruong()
{
  unsigned long now = millis();

  // Đọc MQ-2 và MQ-135 nhanh (200ms) để phát hiện cháy kịp thời
  if (now - lastGasRead >= GAS_INTERVAL_MS)
  {
    lastGasRead = now;
    currentGas = analogRead(PIN_MQ2);
    currentAir = analogRead(PIN_MQ135);
  }

  // Đọc DHT11 và gửi toàn bộ số liệu lên MQTT mỗi 2 giây
  if (now - lastEnvRead < ENV_INTERVAL_MS)
    return;
  lastEnvRead = now;

  float t = dht.readTemperature();
  float h = dht.readHumidity();
  dhtLoi = isnan(t) || isnan(h);
  if (dhtLoi)
  {
    Serial.println("[MÔI TRƯỜNG] Lỗi đọc DHT11 (kiểm tra dây DATA GPIO 4)");
  }
  else
  {
    currentTemp = t;
    currentHum = h;
  }

  // Chưa từng đọc được DHT11 hợp lệ thì chưa gửi JSON môi trường
  if (isnan(currentTemp))
    return;

  JsonDocument doc;
  doc["temp"] = round(currentTemp * 10.0f) / 10.0f;
  doc["hum"] = round(currentHum * 10.0f) / 10.0f;
  doc["gas"] = currentGas;
  doc["air"] = currentAir;
  doc["rssi"] = WiFi.RSSI();
  guiJson("garage/env", doc);
}

// Tính năng 3b: Báo cháy tự động tại chỗ (IR, MQ-2, DHT11)
void xuLyBaoChay()
{
  // Lưu trạng thái cũ TRƯỚC mọi thay đổi để phát hiện được cả lúc bỏ "suppressed"
  bool prevAlarm = alarmOn;
  bool prevSuppressed = suppressed;

  bool vuotNguong = dangVuotNguongChay();
  if (suppressed && !vuotNguong)
  {
    suppressed = false;
    Serial.println("[BÁO CHÁY] Gas/nhiệt đã về dưới ngưỡng cháy -> bỏ tạm ngưng, lần vượt ngưỡng tới sẽ báo lại");
  }

  static unsigned long lastIrSample = 0;
  const unsigned long now = millis();
  if (now - lastIrSample >= IR_SAMPLE_MS)
  {
    lastIrSample = now;
    const int irAdc = analogRead(PIN_IR_FLAME);
    currentIr = irAdc;
    if (IR_FIRE_ADC < 0)
    {
      // Chế độ hiệu chuẩn: chỉ in khi giá trị đổi đáng kể (>= 50) để không tràn Serial Monitor
      static int lastIrPrinted = -1000;
      if (abs(irAdc - lastIrPrinted) >= 50)
      {
        lastIrPrinted = irAdc;
        Serial.printf("[IR] ADC=%d (hiệu chuẩn: chỉ in khi đổi >= 50)\n", irAdc);
      }
    }
    else
    {
      irNow = IR_FIRE_ON_HIGH ? irAdc >= IR_FIRE_ADC : irAdc <= IR_FIRE_ADC;
    }
  }

  // Kích hoạt báo cháy theo phép OR: IR HOẶC vượt ngưỡng gas/nhiệt
  if (!alarmOn)
  {
    if (irNow)
    {
      alarmOn = true;
      alarmCause = "ir";
    }
    else if (!suppressed && vuotNguong)
    {
      alarmOn = true;
      alarmCause = (currentGas >= gasFire) ? "gas" : "temp";
    }
  }

  // Điều khiển còi và nhấp nháy LED đỏ mỗi 500ms
  digitalWrite(PIN_BUZZER, (alarmOn && sirenEnabled) ? HIGH : LOW);
  if (alarmOn)
  {
    if (millis() - lastBlink >= ALARM_BLINK_MS)
    {
      lastBlink = millis();
      redLedState = !redLedState;
    }
  }
  else
  {
    redLedState = false;
  }
  digitalWrite(PIN_LED_RED, redLedState ? HIGH : LOW);

  if (alarmOn != prevAlarm || suppressed != prevSuppressed)
  {
    guiTrangThaiBaoChay();
  }

  // In lý do và thao tác ngay lúc vừa kích hoạt báo cháy
  if (alarmOn && !prevAlarm)
  {
    Serial.println("\n!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
    if (alarmCause == "ir")
      Serial.printf("[BÁO CHÁY] KÍCH HOẠT - IR phát hiện lửa (ADC = %d, ngưỡng %s %d)\n",
                    currentIr, IR_FIRE_ON_HIGH ? ">=" : "<=", IR_FIRE_ADC);
    else if (alarmCause == "gas")
      Serial.printf("[BÁO CHÁY] KÍCH HOẠT - Khí gas MQ-2 = %d >= %d\n", currentGas, gasFire);
    else
      Serial.printf("[BÁO CHÁY] KÍCH HOẠT - Nhiệt độ = %.1f °C >= %.1f °C\n", currentTemp, tempFire);
    Serial.printf("  -> ESP32 đã: %s, nháy LED đỏ, %s\n",
                  sirenEnabled ? "bật còi" : "KHÔNG bật còi (còi đang bị tắt từ Web)",
                  fanAuto ? "bật quạt hút" : "quạt đang MANUAL nên KHÔNG tự bật");
    Serial.println("  -> Cần làm: kiểm tra hiện trường, sơ tán, ngắt nguồn gas/điện;");
    Serial.println("     xử lý xong thì nhập mã PIN trên Web để tắt báo cháy");
    Serial.println("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!\n");
  }
}

// Tính năng 4: Quạt hút khí độc tự động (có độ trễ ngưỡng 1600 bật / 1200 tắt)
void xuLyQuat()
{
  if (!fanAuto)
    return;

  bool prevFan = fanOn;
  if (!fanOn && (alarmOn || currentGas >= gasFanOn || currentAir >= airFanOn))
  {
    fanOn = true;
  }
  else if (fanOn && !alarmOn && currentGas <= gasFanOff && currentAir <= airFanOff)
  {
    fanOn = false;
  }

  digitalWrite(PIN_FAN, fanOn ? HIGH : LOW);
  if (fanOn != prevFan)
  {
    guiTrangThaiQuat();
    if (fanOn)
    {
      Serial.print("[QUẠT] BẬT tự động, lý do:");
      if (alarmOn)
        Serial.print(" đang báo cháy;");
      if (currentGas >= gasFanOn)
        Serial.printf(" MQ-2 = %d >= %d;", currentGas, gasFanOn);
      if (currentAir >= airFanOn)
        Serial.printf(" MQ-135 = %d >= %d;", currentAir, airFanOn);
      Serial.println();
    }
    else
    {
      Serial.printf("[QUẠT] TẮT tự động: hết báo cháy, MQ-2 = %d <= %d và MQ-135 = %d <= %d\n",
                    currentGas, gasFanOff, currentAir, airFanOff);
    }
  }
}

// ============================================================================
// 7b. BÁO CÁO TRẠNG THÁI TRÊN SERIAL MONITOR (GIÁ TRỊ, PHÁN ĐOÁN, THAO TÁC)
// ============================================================================

// Đánh giá mức khí theo ngưỡng; fire < 0 nghĩa là cảm biến này không dùng để báo cháy
const char *danhGiaKhi(int v, int on, int off, int fire)
{
  if (fire >= 0 && v >= fire)
    return "NGUY HIỂM (mức báo cháy)";
  if (v >= on)
    return "CAO (cần hút khí)";
  if (v > off)
    return "Hơi cao (vùng trễ, quạt giữ nguyên trạng thái)";
  return "Bình thường";
}

void inBaoCaoTrangThai()
{
  if (!IN_BAO_CAO)
    return;
  unsigned long now = millis();
  if (now - lastReport < REPORT_INTERVAL_MS)
    return;
  lastReport = now;

  Serial.printf("\n=============== BÁO CÁO TRẠNG THÁI (t = %lu s) ===============\n", now / 1000);

  // ---- Mạng ----
  if (WiFi.status() == WL_CONNECTED)
    Serial.printf("[MẠNG]      WiFi: OK (IP %s, RSSI %d dBm) | MQTT: %s\n",
                  WiFi.localIP().toString().c_str(), WiFi.RSSI(), mqtt.connected() ? "OK" : "MẤT KẾT NỐI");
  else
    Serial.println("[MẠNG]      WiFi: MẤT KẾT NỐI | MQTT: MẤT KẾT NỐI");

  // ---- Môi trường ----
  if (isnan(currentTemp))
  {
    Serial.println("[NHIỆT ĐỘ]  Chưa đọc được DHT11");
  }
  else
  {
    const char *dgNhiet = (currentTemp >= tempFire) ? "NGUY HIỂM (mức báo cháy)"
                          : (currentTemp >= TEMP_WARN) ? "CAO (cảnh báo)"
                                                       : "Bình thường";
    Serial.printf("[NHIỆT ĐỘ]  %.1f °C  (cảnh báo >= %.0f, cháy >= %.0f) -> %s%s\n",
                  currentTemp, TEMP_WARN, tempFire, dgNhiet, dhtLoi ? "  [giá trị cũ, DHT11 vừa đọc lỗi]" : "");
    const char *dgAm = (currentHum < HUM_LOW) ? "Khô" : (currentHum > HUM_HIGH) ? "Ẩm cao" : "Dễ chịu";
    Serial.printf("[ĐỘ ẨM]     %.0f %%  (dễ chịu %.0f..%.0f) -> %s\n", currentHum, HUM_LOW, HUM_HIGH, dgAm);
  }
  Serial.printf("[MQ-2 GAS]  %4d  (quạt >= %d, tắt <= %d, cháy >= %d) -> %s\n",
                currentGas, gasFanOn, gasFanOff, gasFire, danhGiaKhi(currentGas, gasFanOn, gasFanOff, gasFire));
  Serial.printf("[MQ-135]    %4d  (quạt >= %d, tắt <= %d) -> %s\n",
                currentAir, airFanOn, airFanOff, danhGiaKhi(currentAir, airFanOn, airFanOff, -1));
  if (IR_FIRE_ADC < 0)
    Serial.printf("[IR]        ADC = %d  (đang hiệu chuẩn, chưa dùng để báo cháy)\n", currentIr);
  else
    Serial.printf("[IR]        ADC = %d  (lửa khi %s %d) -> %s\n",
                  currentIr, IR_FIRE_ON_HIGH ? ">=" : "<=", IR_FIRE_ADC, irNow ? "PHÁT HIỆN LỬA" : "Bình thường");

  // ---- Bãi đỗ, đèn, quạt, báo cháy ----
  int soChoTrong = (slotA1Occupied ? 0 : 1) + (slotA2Occupied ? 0 : 1);
  Serial.printf("[BÃI ĐỖ]    A1: %s | A2: %s  -> còn trống %d/2 chỗ\n",
                slotA1Occupied ? "CÓ XE" : "TRỐNG", slotA2Occupied ? "CÓ XE" : "TRỐNG", soChoTrong);
  if (currentDist < 0)
    Serial.printf("[ĐÈN A1]    %s (%s) | siêu âm: không nhận được sóng phản hồi\n",
                  lightOn ? "BẬT" : "TẮT", lightAuto ? "auto" : "manual");
  else
    Serial.printf("[ĐÈN A1]    %s (%s) | khoảng cách %.1f cm (bật khi %d..%d cm)\n",
                  lightOn ? "BẬT" : "TẮT", lightAuto ? "auto" : "manual", currentDist, LIGHT_MIN_CM, LIGHT_MAX_CM);
  Serial.printf("[QUẠT]      %s (%s)\n", fanOn ? "BẬT" : "TẮT", fanAuto ? "auto" : "manual");
  if (alarmOn)
    Serial.printf("[BÁO CHÁY]  ĐANG BÁO - nguyên nhân: %s | còi: %s\n", alarmCause.c_str(), sirenEnabled ? "BẬT" : "TẮT");
  else
    Serial.printf("[BÁO CHÁY]  An toàn%s\n", suppressed ? " (tạm ngưng: đã tắt từ Web nhưng chỉ số vẫn cao)" : "");

  // ---- Phán đoán & thao tác ----
  Serial.println("------------------- PHÁN ĐOÁN & THAO TÁC -------------------");
  int soCanhBao = 0;

  if (alarmOn)
  {
    soCanhBao++;
    Serial.printf(" (!) ĐANG BÁO CHÁY (nguyên nhân: %s)\n", alarmCause.c_str());
    Serial.printf("     ESP32 đã: %s, nháy LED đỏ, %s\n",
                  sirenEnabled ? "kêu còi" : "còi bị tắt từ Web",
                  fanOn ? "quạt hút đang chạy" : "quạt đang TẮT (manual)");
    Serial.println("     Cần làm: kiểm tra hiện trường, sơ tán; xử lý xong nhập PIN trên Web để tắt báo");
    if (!fanOn)
      Serial.println("     Cần làm: bật quạt hoặc chuyển quạt về Auto trên Web để hút khói");
  }

  if (suppressed)
  {
    soCanhBao++;
    Serial.println(" (!) Đã tắt báo cháy nhưng gas/nhiệt vẫn trên ngưỡng cháy");
    Serial.println("     Cần làm: tiếp tục theo dõi; hệ thống sẽ báo lại khi chỉ số về bình thường rồi vượt lại");
  }

  if (currentGas >= gasFanOn || currentAir >= airFanOn)
  {
    soCanhBao++;
    Serial.printf(" (!) Khí gas/khí độc cao (MQ-2 = %d, MQ-135 = %d; ngưỡng bật quạt %d/%d)\n",
                  currentGas, currentAir, gasFanOn, airFanOn);
    if (fanAuto)
      Serial.printf("     ESP32 đã: tự bật quạt hút; quạt tắt khi MQ-2 <= %d và MQ-135 <= %d\n", gasFanOff, airFanOff);
    else if (fanOn)
      Serial.println("     Quạt đang BẬT (manual)");
    else
      Serial.println("     Quạt đang TẮT ở chế độ manual -> Cần làm: bật quạt hoặc chuyển quạt về Auto trên Web");
    Serial.println("     Cần làm: kiểm tra nguồn rò rỉ gas, không bật lửa/công tắc điện gần khu vực");
  }
  else if (fanOn && fanAuto && !alarmOn)
  {
    Serial.printf(" (i) Quạt vẫn chạy: chờ MQ-2 <= %d và MQ-135 <= %d mới tắt (độ trễ ngưỡng)\n", gasFanOff, airFanOff);
  }

  if (!isnan(currentTemp) && currentTemp >= TEMP_WARN && currentTemp < tempFire)
  {
    soCanhBao++;
    Serial.printf(" (!) Nhiệt độ cao %.1f °C (>= %.0f), chưa tới mức báo cháy %.0f °C\n", currentTemp, TEMP_WARN, tempFire);
    Serial.println("     Cần làm: kiểm tra nguồn nhiệt, tăng thông gió");
  }

  if (!isnan(currentHum) && (currentHum < HUM_LOW || currentHum > HUM_HIGH))
  {
    Serial.printf(" (i) Độ ẩm %.0f %% ngoài khoảng dễ chịu %.0f..%.0f %%\n", currentHum, HUM_LOW, HUM_HIGH);
  }

  if (isnan(currentTemp) || dhtLoi)
  {
    soCanhBao++;
    Serial.println(" (!) DHT11 không đọc được: kiểm tra dây DATA GPIO 4 và trở kéo lên 4.7k-10k");
    if (isnan(currentTemp))
      Serial.println("     Hệ quả: chưa báo cháy theo nhiệt độ và chưa gửi số liệu môi trường lên Web");
  }

  if (WiFi.status() != WL_CONNECTED || !mqtt.connected())
  {
    Serial.println(" (i) Mất kết nối Web: mọi logic an toàn vẫn chạy tại chỗ, ESP32 đang tự kết nối lại");
  }

  if (soCanhBao == 0)
    Serial.println(" (OK) Mọi chỉ số trong ngưỡng an toàn, không cần thao tác");
  Serial.println("=============================================================");
}

// ============================================================================
// 8. KHỞI TẠO (SETUP) & VÒNG LẶP CHÍNH (LOOP)
// ============================================================================
void setup()
{
  Serial.setTxBufferSize(2048); // Bộ đệm lớn để in báo cáo không làm chậm vòng lặp (phải gọi trước begin)
  Serial.begin(115200);
  Serial.println("\n=== KHOI DONG SMART GARAGE (NHOM 16) ===");

  // Khai báo chân Input / Output
  // Kéo lên bên trong: chân không bị "thả nổi" khi cảm biến chưa kéo xuống LOW
  pinMode(PIN_HALL_1, INPUT_PULLUP);
  pinMode(PIN_HALL_2, INPUT_PULLUP);
  pinMode(PIN_IR_FLAME, INPUT);
  pinMode(PIN_MQ135, INPUT);
  pinMode(PIN_MQ2, INPUT);

  pinMode(PIN_LED_YELLOW, OUTPUT);
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_FAN, OUTPUT);

  digitalWrite(PIN_LED_YELLOW, LOW);
  digitalWrite(PIN_LED_RED, LOW);
  digitalWrite(PIN_BUZZER, LOW);
  digitalWrite(PIN_FAN, LOW);

  analogReadResolution(12); // Độ phân giải ADC 12-bit (0..4095)
  dht.begin();

  // Kết nối WiFi & MQTT
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("[WiFi] Đang kết nối ");
  Serial.println(WIFI_SSID);

#if MQTT_USE_TLS
  netClient.setInsecure(); // Kết nối HiveMQ Cloud TLS (cổng 8883)
#endif
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(nhanLenhMqtt);
}

void loop()
{
  duyTriKetNoiMang();
  xuLyMoiTruong();
  xuLyBaoChay();
  xuLyQuat();
  xuLyBaiDo();
  xuLyDenTuDong();
  inBaoCaoTrangThai();
}
