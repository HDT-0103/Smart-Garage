# Hầm xe thông minh (Smart Garage)

Hệ thống theo dõi và điều khiển hầm gửi xe 2 chỗ: chỗ đỗ, đèn tự động, nhiệt độ/độ ẩm/khí gas, báo cháy, quạt hút.

Dự án có 3 phần, mỗi phần một thư mục:

| Phần | Thư mục | Chạy ở đâu |
|---|---|---|
| **Mạch ESP32** (firmware) | [`firmware/`](firmware/) | Nạp xuống ESP32 bằng Arduino IDE (1 file `.ino`) hoặc PlatformIO |
| **Backend** | [`backend/`](backend/) | Node.js trên laptop |
| **Web dashboard** | `index.html`, `src/` (thư mục gốc, để Vercel build) | Vercel, hoặc `npm run dev` |

```
ESP32 + cảm biến --MQTT--> broker (Mosquitto / HiveMQ) --MQTT--> Backend --SSE--> Web
                                                                  |
                                                                  v
                                                         Postgres (lưu lịch sử)
ESP32 <--MQTT-- broker <--MQTT-- Backend <--POST /api/cmd-- Web (bấm nút)
```

- **Cài đặt và chạy từ đầu (phần mềm, thư viện, nạp ESP32, xử lý lỗi):** xem [docs/huong-dan-chay.md](docs/huong-dan-chay.md)
- **Thầy hỏi tính năng nào thì mở file nào:** xem [docs/van-dap.md](docs/van-dap.md)
- **Linh kiện, topic MQTT, cách nối mạch:** xem [docs/ket-noi-thiet-bi.md](docs/ket-noi-thiet-bi.md)
- **Deploy backend lên mạng + lưu dữ liệu (HiveMQ Cloud, Render, Supabase):** xem [docs/deploy.md](docs/deploy.md)

## Chạy nhanh

Lần đầu cài máy, làm theo [docs/huong-dan-chay.md](docs/huong-dan-chay.md). Chỉ xem giao diện thì chỉ cần `npm install && npm run dev`.

```bash
# 1. MQTT broker
#    Windows: "C:\Program Files\mosquitto\mosquitto.exe" -c backend/mosquitto/mosquitto.conf -v
#    macOS (brew install mosquitto):
mosquitto -c backend/mosquitto/mosquitto.conf -v

# 2. Backend
cd backend && cp .env.example .env && npm install && npm run dev

# 3. Web, nối vào backend
npm install && npm run dev
# mở http://localhost:5173/?backend=http://localhost:3001
```

Chưa có mạch thì chạy `cd backend && npm run fake-esp32` để giả làm một ESP32 gửi dữ liệu (công cụ test, không phải code mạch).

Web có 2 chế độ, thấy ở chip góc trên bên phải:

- **Dữ liệu mô phỏng** (mặc định, bản đang deploy Vercel): web tự sinh dữ liệu, có thanh nút mô phỏng ở cuối trang.
- **Dữ liệu thật**: mở web kèm `?backend=<địa chỉ backend>`. Web nhớ địa chỉ này, mở `?backend=off` để quay lại mô phỏng.

## Cấu trúc

```
firmware/                         MẠCH ESP32 (C++ / Arduino IDE & PlatformIO)
  SmartGarage_Arduino/            File C++ đơn giản gộp 1 file cho Arduino IDE (.ino)
  platformio.ini                  Board + thư viện (PubSubClient, ArduinoJson, DHT)
  include/
    config.h                      Bật/tắt tính năng, chân GPIO, ngưỡng, chu kỳ đọc
    topics.h                      Toàn bộ MQTT topic mạch gửi/nhận
    secrets.example.h             Mẫu WiFi + MQTT (copy thành secrets.h)
  src/
    main.cpp                      Chỉ gọi init()/loop() của core và từng tính năng
    core/wifi_manager.*           Kết nối và tự nối lại WiFi
    core/mqtt_client.*            Kết nối MQTT, Last Will "offline", nhận lệnh
    features/parking/             2 Grove Hall ô đỗ (GPIO 16, 17)
    features/lighting/            Grove Ultrasonic 1 chân (GPIO 18) + LED vàng (GPIO 25)
    features/environment/         DHT11 (GPIO 4), MQ-2 (GPIO 35), MQ-135 (GPIO 34)
    features/fire/                Báo cháy: IR (19), nút (23), LED đỏ (26), còi (27)
    features/fan/                 Quạt hút qua transistor (GPIO 14)

backend/                          BACKEND (Node.js)
  mosquitto/mosquitto.conf        Cấu hình broker cho demo LAN
  src/
    index.js                      Chỉ nối các phần: MQTT -> router -> tính năng -> Web
    config/env.js                 Đọc backend/.env (địa chỉ broker, cổng HTTP)
    config/topics.js              Toàn bộ MQTT topic
    config/thresholds.js          Ngưỡng gas, nhiệt độ
    config/layout.js              Mã ô A1..D5, danh sách ESP32
    core/mqttClient.js            Kết nối broker, publish lệnh
    core/mqttRouter.js            Topic nào -> file tính năng nào
    features/<tính năng>/         Mỗi tính năng: nhận dữ liệu, lưu trạng thái, gửi lệnh
      parking, lighting, environment, fire, fan, devices
    api/httpServer.js             Máy chủ HTTP + CORS
    api/routes.js                 Danh sách API (/api/status, /api/cmd/...)
    api/events.js                 Đẩy dữ liệu realtime xuống Web (SSE)
    api/snapshot.js               Gom trạng thái mọi tính năng
    storage/schema.sql            Bảng env_readings, events
    storage/db.js                 Kết nối Postgres (bỏ qua nếu chưa đặt DATABASE_URL)
    storage/history.js            Ghi / đọc lịch sử, xoá dữ liệu cũ
  tools/fake-esp32.js             Công cụ test: giả làm ESP32

src/                              WEB DASHBOARD (Vite + JS thuần)
  main.js                         Khởi động: chọn backend thật hoặc mô phỏng
  App.js                          Ghép component, danh sách tab
  config.js                       Bố cục bãi, ESP32, ngưỡng, địa chỉ backend
  settings.js                     Ngưỡng, mã PIN chỉnh trên web (localStorage)
  store.js                        Trạng thái toàn hệ thống + selectors
  logic/                          Quy tắc nghiệp vụ theo tính năng (parking, lights, environment, fire, fan, devices, log)
  services/
    backend.js                    Nhận dữ liệu từ backend (SSE) và gửi lệnh (fetch)
    device.js                     sendCommand(): lệnh trên web -> API backend
    simulator.js                  Dữ liệu giả lập (chỉ ở chế độ mô phỏng)
    alerts.js                     Thông báo trình duyệt, còi báo cháy
  components/                     Header, tab, dải cảnh báo, sơ đồ bãi, biểu đồ, hộp PIN...
  views/                          Mỗi tab một file (Tổng quan, Bãi đỗ, Chiếu sáng, An toàn, Nhật ký, Thiết bị, Cài đặt)
  styles/                         Màu, bố cục chung

render.yaml                       Cấu hình deploy backend lên Render

docs/
  huong-dan-chay.md               Cài đặt, thư viện, chạy và xử lý lỗi từ đầu
  van-dap.md                      Bảng tra: câu hỏi -> file
  ket-noi-thiet-bi.md             Linh kiện, topic MQTT, chạy cả hệ thống
  deploy.md                       Deploy backend + broker + database lên mạng
```

## Ghi chú cho buổi demo

- Mã PIN mặc định là **1234**, đổi trong tab Cài đặt. PIN chỉ lưu trong trình duyệt, phù hợp để demo, chưa phải bảo mật thật.
- Ngưỡng chỉnh trong tab Cài đặt được lưu trên trình duyệt và gửi xuống ESP32 qua topic `garage/cmd/config` (lưu ý: sau khi ESP32 khởi động lại sẽ dùng ngưỡng mặc định trong code).
- MQ-2 và MQ-135 hiển thị giá trị ADC 0..4095 (chưa hiệu chuẩn ra ppm). Ngưỡng mặc định: quạt bật 1600, tắt 1200, báo cháy 2800.
- Âm thanh báo cháy chỉ phát được sau khi đã bấm vào trang ít nhất một lần (quy định của trình duyệt).
- Chế độ thật chỉ hiện những ESP32 đã từng kết nối. Nếu cả mô hình dùng 1 ESP32 (`DEVICE_ID "main"`), các ô đỗ và đèn được tính theo ESP32 đó.
