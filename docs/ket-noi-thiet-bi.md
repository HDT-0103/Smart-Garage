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

## 2. Linh kiện gợi ý (theo file Excel ý tưởng)

| Chức năng | Linh kiện | Ghi chú |
|---|---|---|
| Phát hiện xe ở ô đỗ | Cảm biến từ trường QMC5883L, hoặc cảm biến Hall A3144 + nam châm trên xe mô hình | QMC5883L có địa chỉ I2C cố định, muốn dùng nhiều con phải thêm mạch TCA9548A. Với mô hình thì A3144 rẻ và dễ hơn. |
| Đèn tự động | Cảm biến siêu âm HC-SR04 + LED | 20 cái HC-SR04 thì quá nhiều chân. Nên đặt 1 cảm biến cho mỗi đoạn lối đi, hoặc dùng cảm biến PIR. |
| Báo cháy | MQ-2 (gas), DHT22 (nhiệt độ, độ ẩm), còi buzzer, LED đỏ, nút nhấn | MQ-2 cần làm nóng khoảng 1–2 phút trước khi đo đúng, và phải hiệu chỉnh lại ngưỡng ppm. |
| Hút khí độc | Quạt 5V/12V + module relay hoặc MOSFET | Không cấp nguồn quạt trực tiếp từ chân ESP32. |

**Mô hình đồ án không cần đủ 20 cảm biến.** Có thể làm thật 2–4 ô, các ô còn lại vẫn chạy mô phỏng (các ô còn lại để trống trên dashboard).

## 3. MQTT topic

Dữ liệu gửi dạng JSON, mọi topic bắt đầu bằng `garage/`. Danh sách đầy đủ trong `firmware/include/topics.h` và `backend/src/config/topics.js`.

### ESP32 gửi lên

| Topic | Ví dụ payload | Khi nào | Retain |
|---|---|---|---|
| `garage/env` | `{"temp":30.4,"hum":66,"gas":182}` | 2 giây | |
| `garage/slot/A1` | `{"occupied":true,"field":135}` | Khi đổi trạng thái | có |
| `garage/motion/A1` | `{"distance":85}` | Mỗi lần đo (1 giây) | |
| `garage/light/A1/state` | `{"on":true,"mode":"auto"}` | Khi đổi trạng thái | có |
| `garage/fan/state` | `{"on":true,"mode":"auto"}` | Khi đổi trạng thái | có |
| `garage/fire/state` | `{"alarm":true,"cause":"gas","siren":true,"button":false,"suppressed":false}` | Khi đổi trạng thái | có |
| `garage/device/<id>/status` | `online` / `offline` | Khi kết nối; `offline` do broker gửi (Last Will) | có |

`cause` là `gas`, `temp` hoặc `button`. `suppressed = true` nghĩa là đã tắt từ web nhưng chỉ số vẫn cao.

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

Chưa có mạch: thay bước 3 bằng `cd backend && npm run fake-esp32` (giả một ESP32 `main` có ô A1, đèn A1; phím `g` rò rỉ gas, `c` xe vào/ra, `m` có người).

### Dùng bản web trên Vercel

Mở `https://<tên-app>.vercel.app/?backend=http://localhost:3001` trên chính laptop đang chạy backend.

- Chrome cho phép trang HTTPS gọi `http://localhost`, có thể hỏi quyền truy cập mạng cục bộ lần đầu: bấm Cho phép.
- Safari và địa chỉ LAN kiểu `http://192.168.x.x` bị chặn (trang HTTPS không được gọi HTTP). Khi đó dùng `npm run dev` trên laptop, hoặc đưa backend lên một địa chỉ HTTPS.
- Không cần đặt `VITE_BACKEND_URL` trên Vercel: bản deploy giữ chế độ mô phỏng cho người khác xem, chỉ máy có `?backend=` mới dùng dữ liệu thật.

## 5. Thứ tự làm và kiểm tra

1. Chạy broker + backend + `npm run fake-esp32`, mở web ở chế độ thật: thấy biểu đồ chạy, bấm quạt thấy terminal fake nhận lệnh. Bước này chưa cần mạch.
2. Nạp firmware chỉ bật `FEATURE_ENV_ENABLED` + DHT22, thấy nhiệt độ thật trên web.
3. Thêm MQ-2 + quạt, rồi báo cháy, rồi ô đỗ, rồi đèn.
4. Rút điện ESP32: sau vài giây web báo "mất kết nối (MQTT Last Will)". Rút WiFi khi gas cao: ESP32 vẫn tự bật còi và quạt.

## 6. Lưu ý phần cứng

- **MQ-2** (`env_feature.cpp`): cần làm nóng 1–2 phút sau khi cấp nguồn. Hàm `readGasPpm()` đang quy đổi tuyến tính ADC -> 0..1000, cần hiệu chỉnh theo điện trở chuẩn R0 ngoài không khí sạch nếu muốn ra ppm thật.
- **Quạt** (`fan_feature.cpp`): điều khiển qua module relay hoặc MOSFET, không cấp nguồn quạt trực tiếp từ chân GPIO.
- **Hall A3144** (`parking_feature.cpp`): kéo xuống LOW khi có nam châm, dùng `INPUT_PULLUP`.
- **HC-SR04** (`lighting_feature.cpp`): chân Echo ra 5V, nên qua cầu chia áp xuống 3.3V trước khi vào ESP32.
- Mosquitto `allow_anonymous true` chỉ dùng trong mạng LAN khi demo.
