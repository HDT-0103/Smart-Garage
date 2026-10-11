# Hướng dẫn nối thiết bị thật vào dashboard

Hiện tại dashboard chạy bằng dữ liệu mô phỏng (`src/services/simulator.js`). Tài liệu này ghi lại cách nối ESP32 vào khi làm phần cứng.

## 1. Kiến trúc đề xuất

```
[ESP32 + cảm biến] --WiFi--> [MQTT broker] <--WebSocket-- [Dashboard web]
        ^                                                       |
        +------------------- lệnh điều khiển -------------------+
```

- **MQTT broker:** chọn một trong hai
  - Mosquitto chạy trên laptop: miễn phí, chạy trong mạng LAN, hợp để demo ở lớp.
  - HiveMQ Cloud (gói free): truy cập được từ mọi nơi, không cần cài gì.
- **ESP32** dùng thư viện `PubSubClient` + `ArduinoJson`.
- **Web** dùng thư viện `mqtt` (mqtt.js), kết nối qua WebSocket.

### Nguyên tắc quan trọng: logic an toàn phải chạy trên ESP32

Ở bản demo, việc quyết định bật quạt hay báo cháy đang nằm trên web (`src/logic/`). Khi làm thật thì **ESP32 phải tự quyết**, vì nếu tắt trình duyệt hay mất mạng thì hệ thống vẫn phải báo cháy và bật quạt.

| Việc | Bản demo | Bản thật |
|---|---|---|
| Gas vượt ngưỡng thì bật quạt | Web | ESP32 |
| Vượt ngưỡng thì kêu loa, nháy đèn | Web | ESP32 |
| Đèn tự sáng khi có chuyển động | Web | ESP32 |
| Hiển thị, biểu đồ, nhật ký | Web | Web |
| Bấm nút bật/tắt, tắt báo cháy | Web gửi lệnh | Web gửi lệnh, ESP32 thực hiện rồi báo lại trạng thái |

Khi nối thật, web chỉ cần **hiển thị trạng thái ESP32 gửi lên** và **gửi lệnh xuống**.

## 2. Linh kiện gợi ý (theo file Excel ý tưởng)

| Chức năng | Linh kiện | Ghi chú |
|---|---|---|
| Phát hiện xe ở ô đỗ | Cảm biến từ trường QMC5883L, hoặc cảm biến Hall A3144 + nam châm trên xe mô hình | QMC5883L có địa chỉ I2C cố định, muốn dùng nhiều con phải thêm mạch TCA9548A. Với mô hình thì A3144 rẻ và dễ hơn. |
| Đèn tự động | Cảm biến siêu âm HC-SR04 + LED | 20 cái HC-SR04 thì quá nhiều chân. Nên đặt 1 cảm biến cho mỗi đoạn lối đi, hoặc dùng cảm biến PIR. |
| Báo cháy | MQ-2 (gas), DHT22 (nhiệt độ, độ ẩm), còi buzzer, LED đỏ, nút nhấn | MQ-2 cần làm nóng khoảng 1–2 phút trước khi đo đúng, và phải hiệu chỉnh lại ngưỡng ppm. |
| Hút khí độc | Quạt 5V/12V + module relay hoặc MOSFET | Không cấp nguồn quạt trực tiếp từ chân ESP32. |

**Mô hình đồ án không cần đủ 20 cảm biến.** Có thể làm thật 2–4 ô, các ô còn lại vẫn chạy mô phỏng (xem mục 6).

## 3. Thiết kế chủ đề (topic) MQTT

Dữ liệu gửi dạng JSON. Mọi topic bắt đầu bằng `garage/`.

### ESP32 gửi lên (web lắng nghe)

| Topic | Ví dụ payload | Tần suất |
|---|---|---|
| `garage/env` | `{"temp":30.4,"hum":66,"gas":182}` | 2 giây |
| `garage/slot/B3` | `{"occupied":true,"field":135}` | Khi đổi trạng thái |
| `garage/motion/B3` | `{"distance":85}` | Khi có chuyển động |
| `garage/light/B3/state` | `{"on":true,"mode":"auto"}` | Khi đổi trạng thái |
| `garage/fan/state` | `{"on":true,"mode":"auto"}` | Khi đổi trạng thái |
| `garage/fire/state` | `{"alarm":true,"cause":"gas","siren":true,"button":false}` | Khi đổi trạng thái |
| `garage/device/<tên>/status` | `"online"` / `"offline"` | Dùng tính năng Last Will của MQTT |

### Web gửi xuống (ESP32 lắng nghe)

| Topic | Ví dụ payload |
|---|---|
| `garage/cmd/light/B3` | `{"on":false}` hoặc `{"mode":"auto"}` |
| `garage/cmd/light/all` | `{"mode":"manual","on":true}` |
| `garage/cmd/fan` | `{"on":true}` hoặc `{"mode":"auto"}` |
| `garage/cmd/fire` | `{"alarm":false}` (tắt báo cháy) |
| `garage/cmd/siren` | `{"enabled":false}` |

Các topic `.../status` nên gửi với cờ **retain**, để vừa mở web là thấy ngay trạng thái hiện tại.

## 4. Phần web cần sửa

### Bước 1: cài thư viện
```bash
npm install mqtt
```

### Bước 2: tạo `src/services/mqtt.js`
```js
import mqtt from 'mqtt';
import { ingestEnv } from '../logic/environment.js';
import { onMotion } from '../logic/lights.js';
import { setOccupied } from '../logic/parking.js';
import { state, notify } from '../store.js';

// Mosquitto trên laptop: ws://<IP-laptop>:9001
// HiveMQ Cloud:          wss://<cluster>.hivemq.cloud:8884/mqtt
const BROKER = 'ws://192.168.1.10:9001';

export const client = mqtt.connect(BROKER, { username: '', password: '' });

client.on('connect', () => client.subscribe('garage/#'));

client.on('message', (topic, buf) => {
  const data = JSON.parse(buf.toString());
  const [, type, id, sub] = topic.split('/');

  if (type === 'env') ingestEnv({ t: Date.now(), ...data });
  if (type === 'slot') setOccupied(id, data.occupied, data.field);
  if (type === 'motion') onMotion(id, data.distance);
  if (type === 'light' && sub === 'state') Object.assign(state.lights[id], data);
  if (type === 'fan' && id === 'state') Object.assign(state.fan, data);
  if (type === 'fire' && id === 'state') Object.assign(state.fire, { alarm: data.alarm, sirenEnabled: data.siren, buttonPressed: data.button });
  notify();
});
```

### Bước 3: sửa `sendCommand()` trong `src/services/device.js`
Gửi lệnh lên topic tương ứng ở bảng mục 3, ví dụ `client.publish('garage/cmd/fan', JSON.stringify({ on: true }))`.

### Bước 4: tắt mô phỏng
- Trong `src/main.js`: thay `startSimulator()` bằng `import './services/mqtt.js'`.
- Bỏ `SimBar` khỏi `src/App.js`.
- Bỏ các đoạn tự quyết bật quạt / báo cháy trong `src/logic/environment.js` và `src/logic/fire.js`, vì ESP32 đã làm việc đó.

## 5. Phần ESP32 (khung code Arduino)

```cpp
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <DHT.h>

const char* WIFI_SSID = "...";
const char* WIFI_PASS = "...";
const char* MQTT_HOST = "192.168.1.10";   // IP laptop chạy Mosquitto

const int PIN_MQ2 = 34, PIN_DHT = 4, PIN_FAN = 26, PIN_BUZZER = 27, PIN_LED_ALARM = 25, PIN_FIRE_BTN = 33;
const int GAS_FAN_ON = 400, GAS_FAN_OFF = 250, GAS_FIRE = 800;   // giống src/config.js
const float TEMP_FIRE = 55;

WiFiClient net;
PubSubClient mqtt(net);
DHT dht(PIN_DHT, DHT22);

bool fanOn = false, fanAuto = true, alarmOn = false, sirenEnabled = true;

void publishJson(const char* topic, JsonDocument& doc, bool retain = false) {
  char buf[128];
  serializeJson(doc, buf);
  mqtt.publish(topic, buf, retain);
}

void onCommand(char* topic, byte* payload, unsigned int len) {
  JsonDocument doc;
  deserializeJson(doc, payload, len);
  String t = topic;
  if (t == "garage/cmd/fan") {
    if (doc["mode"].is<const char*>()) fanAuto = doc["mode"] == String("auto");
    if (doc["on"].is<bool>()) { fanAuto = false; fanOn = doc["on"]; }
  }
  if (t == "garage/cmd/fire" && doc["alarm"] == false) alarmOn = false;
  if (t == "garage/cmd/siren") sirenEnabled = doc["enabled"];
}

void connectMqtt() {
  while (!mqtt.connected()) {
    // Last Will: nếu ESP32 mất kết nối, broker tự báo "offline" cho web
    if (mqtt.connect("garage-main", "garage/device/main/status", 1, true, "offline")) {
      mqtt.publish("garage/device/main/status", "online", true);
      mqtt.subscribe("garage/cmd/#");
    } else delay(2000);
  }
}

void setup() {
  pinMode(PIN_FAN, OUTPUT); pinMode(PIN_BUZZER, OUTPUT); pinMode(PIN_LED_ALARM, OUTPUT);
  pinMode(PIN_FIRE_BTN, INPUT_PULLUP);
  dht.begin();
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(500);
  mqtt.setServer(MQTT_HOST, 1883);
  mqtt.setCallback(onCommand);
}

unsigned long lastEnv = 0;

void loop() {
  if (!mqtt.connected()) connectMqtt();
  mqtt.loop();

  if (millis() - lastEnv > 2000) {
    lastEnv = millis();
    float temp = dht.readTemperature(), hum = dht.readHumidity();
    int gas = map(analogRead(PIN_MQ2), 0, 4095, 0, 1000);   // TODO: hiệu chỉnh MQ-2 ra ppm thật

    // Logic an toàn chạy ngay trên ESP32
    if (fanAuto) { if (gas >= GAS_FAN_ON) fanOn = true; else if (gas < GAS_FAN_OFF) fanOn = false; }
    if (gas >= GAS_FIRE || temp >= TEMP_FIRE) alarmOn = true;

    JsonDocument env; env["temp"] = temp; env["hum"] = hum; env["gas"] = gas;
    publishJson("garage/env", env);
  }

  if (digitalRead(PIN_FIRE_BTN) == LOW) alarmOn = true;

  digitalWrite(PIN_FAN, fanOn);
  digitalWrite(PIN_LED_ALARM, alarmOn && (millis() / 300) % 2);
  digitalWrite(PIN_BUZZER, alarmOn && sirenEnabled);
  // TODO: chỉ publish garage/fan/state và garage/fire/state khi trạng thái thay đổi
}
```

Phần ô đỗ và đèn làm tương tự: đọc cảm biến Hall/từ trường và HC-SR04, rồi publish lên `garage/slot/<mã>` và `garage/motion/<mã>`.

## 6. Chạy kết hợp: vài ô thật, phần còn lại mô phỏng

Với mô hình chỉ có vài cảm biến, có thể giữ mô phỏng cho các ô chưa có phần cứng:

- Trong `src/config.js`, thêm danh sách ô có cảm biến thật, ví dụ `REAL_SLOTS = ['A1', 'A2']`.
- Trong `src/services/simulator.js`, bỏ qua các ô nằm trong `REAL_SLOTS` khi mô phỏng xe vào/ra và chuyển động.

Như vậy lúc demo, sơ đồ vẫn đủ 20 ô sinh động, còn 2 ô thật phản ứng đúng khi đặt xe mô hình vào.

## 7. Thứ tự làm gợi ý

1. Cài Mosquitto trên laptop, bật cổng WebSocket 9001. Dùng MQTTX (app desktop) để gửi tay vài tin nhắn thử theo bảng mục 3.
2. Nối web với broker (mục 4). Gửi tay từ MQTTX và xem dashboard có đổi theo không. Bước này **chưa cần ESP32**.
3. Nạp code ESP32 với một cảm biến dễ trước, ví dụ DHT22, để thấy biểu đồ nhiệt độ chạy bằng dữ liệu thật.
4. Thêm lần lượt MQ-2 + quạt, rồi báo cháy, rồi ô đỗ, rồi đèn.
5. Thử rút WiFi của ESP32 để kiểm tra web có hiện "mất kết nối" và ESP32 có còn tự bật quạt, báo cháy không.

### Cấu hình Mosquitto tối thiểu (`mosquitto.conf`)
```
listener 1883
listener 9001
protocol websockets
allow_anonymous true
```
`allow_anonymous true` chỉ dùng khi demo trong mạng LAN. Khi đưa lên mạng ngoài phải đặt mật khẩu.
