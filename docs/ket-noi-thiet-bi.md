# Nối thiết bị thật vào dashboard

## 1. Kiến trúc

```
[ESP32 + cảm biến] --MQTT--> [Mosquitto broker] --MQTT--> [Backend Node.js] --SSE--> [Web dashboard]
        ^                                                        |                        |
        +---------------------- lệnh MQTT -----------------------+<---- POST /api/cmd ---+
```

- **MQTT broker:** Mosquitto chạy trên laptop (demo trong mạng LAN), hoặc HiveMQ Cloud (gói free).
- **ESP32** (`firmware/`): thư viện `PubSubClient` + `ArduinoJson`, chỉ nói chuyện với broker.
- **Backend** (`backend/`): nghe mọi topic `garage/#`, giữ trạng thái, mở API HTTP cho web.
- **Web** (`src/`): nhận dữ liệu realtime từ backend qua Server-Sent Events, gửi lệnh bằng POST.

### Logic an toàn chạy trên ESP32

| Việc | Chế độ mô phỏng | Chế độ thật |
|---|---|---|
| Gas vượt ngưỡng thì bật quạt | Web | ESP32 (`fan_feature.cpp`) |
| Vượt ngưỡng thì kêu loa, nháy đèn | Web | ESP32 (`fire_feature.cpp`) |
| Đèn tự sáng khi có chuyển động | Web | ESP32 (`lighting_feature.cpp`) |
| Hiển thị, biểu đồ, nhật ký | Web | Web |
| Bấm nút bật/tắt, tắt báo cháy | Web | Web gửi lệnh, ESP32 thực hiện rồi báo lại trạng thái |

Ở chế độ thật, `src/logic/environment.js` không tự quyết bật quạt hay báo cháy nữa, chỉ hiển thị những gì ESP32 gửi lên.

## 2. Linh kiện và chân GPIO (ESP32 DevKit V1, nhóm 16)

Khai báo trong `firmware/include/config.h`.

| Linh kiện | GPIO | Loại | Mức tín hiệu | Dùng cho |
|---|---|---|---|---|
| Grove Hall ô 1 | 16 | Vào số | LOW = có nam châm (có xe) | Ô đỗ A1 |
| Grove Hall ô 2 | 17 | Vào số | LOW = có xe | Ô đỗ A2 |
| Grove Ultrasonic | 18 | Một chân SIG, vừa ra vừa vào | | Đo khoảng cách, bật đèn |
| LED vàng | 25 | Ra | HIGH = sáng | Chiếu sáng tự động |
| MQ-135 | 34 | Analog (ADC1) | 0..4095 | Chất lượng không khí, quạt |
| MQ-2 | 35 | Analog (ADC1) | 0..4095 | Khí gas, quạt, báo cháy |
| DHT11 | 4 | Giao thức riêng (thư viện DHT) | | Nhiệt độ, độ ẩm, báo cháy |
| IR tránh vật cản | 19 | Vào số | LOW = phát hiện | Mô phỏng phát hiện lửa |
| Nút nhấn Grove | 23 | Vào số | HIGH = nhấn | Nút báo cháy khẩn cấp |
| LED đỏ | 26 | Ra | nháy 500 ms | Báo cháy |
| Còi (buzzer) | 27 | Ra | HIGH = kêu | Báo cháy |
| Quạt (qua transistor) | 14 | Ra | HIGH = chạy | Hút khí |

- GPIO 34, 35 là chân chỉ đọc thuộc ADC1. ADC2 (GPIO 0, 2, 4, 12-15, 25-27) không đọc analog được khi WiFi đang bật, nên MQ phải nằm ở ADC1.
- IR tránh vật cản không phải cảm biến lửa chuyên dụng, chỉ dùng để mô phỏng điều kiện báo cháy.
- Dashboard vẽ 20 ô, nhưng mô hình chỉ có 2 ô thật (A1, A2) và 1 vùng đèn (A1). Ở chế độ dữ liệu thật, các ô khác để trống.

### Ngưỡng

| Ngưỡng | Giá trị | Ý nghĩa |
|---|---|---|
| `GAS_FAN_ON`, `AIR_FAN_ON` | 1600 | MQ-2 **hoặc** MQ-135 từ mức này: bật quạt |
| `GAS_FAN_OFF`, `AIR_FAN_OFF` | 1200 | MQ-2 **và** MQ-135 đều <= mức này: tắt quạt (độ trễ ngưỡng) |
| `GAS_FIRE` | 2800 | MQ-2 từ mức này: báo cháy |
| `TEMP_FIRE` | 55 °C | Nhiệt độ hợp lệ từ mức này: báo cháy |
| `LIGHT_MIN_CM`..`LIGHT_DIST_CM` | 2..150 cm | Có vật trong khoảng này: bật đèn |
| `LIGHT_HOLD_MS` | 8000 ms | Giữ đèn 8 giây sau lần phát hiện cuối |

Giá trị MQ là số ADC thô, **không phải ppm**. Đây là ngưỡng thử nghiệm cho mô hình, chưa hiệu chuẩn theo nồng độ khí thật.

Báo cháy kích hoạt khi một trong các điều kiện đúng: IR phát hiện, nút nhấn, MQ-2 >= 2800, nhiệt độ >= 55 °C. Đã báo thì giữ nguyên kể cả khi chỉ số giảm, cho tới khi tắt từ web bằng mã PIN.

## 3. MQTT topic

Dữ liệu gửi dạng JSON, mọi topic bắt đầu bằng `garage/`. Danh sách đầy đủ trong `firmware/include/topics.h` và `backend/src/config/topics.js`.

### ESP32 gửi lên

| Topic | Ví dụ payload | Khi nào | Retain |
|---|---|---|---|
| `garage/env` | `{"temp":30.4,"hum":66,"gas":850,"air":920}` (gas, air: ADC) | 2 giây | |
| `garage/slot/A1` | `{"occupied":true,"field":135}` | Khi đổi trạng thái | có |
| `garage/motion/A1` | `{"distance":85}` | Mỗi lần đo (1 giây) | |
| `garage/light/A1/state` | `{"on":true,"mode":"auto"}` | Khi đổi trạng thái | có |
| `garage/fan/state` | `{"on":true,"mode":"auto"}` | Khi đổi trạng thái | có |
| `garage/fire/state` | `{"alarm":true,"cause":"gas","siren":true,"button":false,"suppressed":false}` | Khi đổi trạng thái | có |
| `garage/device/<id>/status` | `online` / `offline` | Khi kết nối; `offline` do broker gửi (Last Will) | có |

`cause` là `gas`, `temp`, `button` hoặc `ir`. `suppressed = true` nghĩa là đã tắt từ web nhưng chỉ số vẫn cao.

### Backend gửi xuống

| Topic | Ví dụ payload |
|---|---|
| `garage/cmd/light/A1` | `{"on":false}` hoặc `{"mode":"auto"}` |
| `garage/cmd/light/all` | `{"mode":"manual","on":true}` hoặc `{"mode":"auto"}` |
| `garage/cmd/fan` | `{"on":true}` hoặc `{"mode":"auto"}` |
| `garage/cmd/fire` | `{"alarm":false}` (tắt báo cháy) |
| `garage/cmd/siren` | `{"enabled":false}` |

### API backend cho web

| API | Việc |
|---|---|
| `GET /api/status` | Toàn bộ trạng thái (mở thử trên trình duyệt để kiểm tra) |
| `GET /api/events` | Luồng realtime SSE: `snapshot` lúc mới nối, sau đó `env`, `slot`, `motion`, `light`, `fan`, `fire`, `device`, `broker` |
| `POST /api/cmd/fan` | `{"on":true}` hoặc `{"mode":"auto"}` |
| `POST /api/cmd/fire/off` | Tắt báo cháy |
| `POST /api/cmd/siren` | `{"enabled":false}` |
| `POST /api/cmd/light/A1` | `{"on":true}` hoặc `{"mode":"auto"}` |
| `POST /api/cmd/light/all` | `{"mode":"manual","on":true}` |

Thử lệnh bằng curl: `curl -X POST localhost:3001/api/cmd/fan -H 'Content-Type: application/json' -d '{"on":true}'`

## 4. Chạy cả hệ thống

1. **Broker:** `brew install mosquitto` (một lần), rồi từ thư mục gốc: `mosquitto -c backend/mosquitto/mosquitto.conf -v`
2. **Backend:** `cd backend && cp .env.example .env && npm install && npm run dev`. Mở `http://localhost:3001/api/status` để kiểm tra.
3. **Mạch:** mở `firmware/` bằng VS Code + PlatformIO. Copy `include/secrets.example.h` thành `include/secrets.h`, điền WiFi, `MQTT_HOST` = IP laptop (xem bằng `ipconfig getifaddr en0`), `DEVICE_ID`. Kiểm tra chân GPIO và `FEATURE_*_ENABLED` trong `include/config.h`, rồi Build + Upload.
4. **Web:** `npm run dev`, mở `http://localhost:5173/?backend=http://localhost:3001`. Chip góc trên đổi thành "Dữ liệu thật".

Chưa có mạch: thay bước 3 bằng `cd backend && npm run fake-esp32` (giả một ESP32 `main` có ô A1, đèn A1; phím `g` rò rỉ gas, `i` IR phát hiện lửa, `b` nút báo cháy, `c` xe vào/ra, `m` có người).

### Dùng bản web trên Vercel

Mở `https://<tên-app>.vercel.app/?backend=http://localhost:3001` trên chính laptop đang chạy backend.

- Chrome cho phép trang HTTPS gọi `http://localhost`, có thể hỏi quyền truy cập mạng cục bộ lần đầu: bấm Cho phép.
- Safari và địa chỉ LAN kiểu `http://192.168.x.x` bị chặn (trang HTTPS không được gọi HTTP). Khi đó dùng `npm run dev` trên laptop, hoặc đưa backend lên một địa chỉ HTTPS.
- Không cần đặt `VITE_BACKEND_URL` trên Vercel: bản deploy giữ chế độ mô phỏng cho người khác xem, chỉ máy có `?backend=` mới dùng dữ liệu thật.

## 5. Thứ tự làm và kiểm tra

1. Chạy broker + backend + `npm run fake-esp32`, mở web ở chế độ thật: thấy biểu đồ chạy, bấm quạt thấy terminal fake nhận lệnh. Bước này chưa cần mạch.
2. Nạp firmware chỉ bật `FEATURE_ENV_ENABLED` + DHT11, thấy nhiệt độ thật trên web.
3. Thêm MQ-2, MQ-135 + quạt, rồi báo cháy (IR, nút), rồi ô đỗ, rồi đèn.
4. Rút điện ESP32: sau vài giây web báo "mất kết nối (MQTT Last Will)". Rút WiFi khi gas cao: ESP32 vẫn tự bật còi và quạt.

## 6. Lưu ý phần cứng

- **MQ-2, MQ-135** (`env_feature.cpp`): cần làm nóng 1–2 phút sau khi cấp nguồn. Module cấp 5V thì chân AO có thể lên tới 5V, phải qua cầu chia áp xuống dưới 3.3V trước khi vào GPIO 34/35.
- **Quạt** (`fan_feature.cpp`): GPIO 14 điều khiển transistor, quạt lấy nguồn riêng, không cấp trực tiếp từ chân GPIO. Nên có diode chống dòng ngược song song với quạt.
- **Grove Hall** (`parking_feature.cpp`): xuống LOW khi có nam châm. Nếu module thực tế ngược mức thì đổi `LOW` thành `HIGH` trong `parkingLoop()`. Kiểm tra cực nam châm.
- **Grove Ultrasonic** (`lighting_feature.cpp`): một chân SIG, code chuyển chân giữa OUTPUT (phát xung) và INPUT (nhận). Cấp 5V thì tín hiệu SIG cũng là 5V, nên dùng mạch chuyển mức hoặc cấp 3.3V nếu module chạy được.
- **LED**: luôn có điện trở hạn dòng (220–330 Ω).
- Mosquitto `allow_anonymous true` chỉ dùng trong mạng LAN khi demo.
