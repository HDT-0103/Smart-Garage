# Bảng tra khi vấn đáp

Mỗi tính năng có một file riêng ở từng tầng. Thầy hỏi tính năng nào thì mở đúng hàng đó.

## 1. Tính năng -> file

| Tính năng | Mạch (`firmware/src/`) | Backend (`backend/src/`) | Web (`src/`) |
|---|---|---|---|
| **Ô đỗ trống / có xe** (2 Grove Hall, GPIO 16, 17) | `features/parking/parking_feature.cpp` | `features/parking/parking.backend.js` | `logic/parking.js` |
| **Đèn tự động** (Grove Ultrasonic GPIO 18 + LED vàng GPIO 25, giữ sáng 8 s, bật/tắt tay) | `features/lighting/lighting_feature.cpp` | `features/lighting/lighting.backend.js` | `logic/lights.js` |
| **Nhiệt độ, độ ẩm, gas, không khí** (DHT11 GPIO 4, MQ-2 GPIO 35, MQ-135 GPIO 34) | `features/environment/env_feature.cpp` | `features/environment/environment.backend.js` | `logic/environment.js` |
| **Báo cháy** (IR GPIO 19, nút GPIO 23, LED đỏ GPIO 26, còi GPIO 27, tắt từ web) | `features/fire/fire_feature.cpp` | `features/fire/fire.backend.js` | `logic/fire.js` |
| **Quạt hút** (transistor GPIO 14, tự bật theo MQ-2/MQ-135, chỉnh tay) | `features/fan/fan_feature.cpp` | `features/fan/fan.backend.js` | `logic/fan.js` |
| **Mất kết nối ESP32** (MQTT Last Will) | `core/mqtt_client.cpp` | `features/devices/devices.backend.js` | `logic/devices.js` |

## 2. Phần dùng chung -> file

| Câu hỏi | File |
|---|---|
| Chân GPIO nào nối cảm biến nào? | `firmware/include/config.h` |
| Ngưỡng gas/nhiệt độ bao nhiêu? | `firmware/include/config.h` (mạch quyết định), `backend/src/config/thresholds.js`, `src/config.js` |
| Có những MQTT topic nào? | `firmware/include/topics.h`, `backend/src/config/topics.js` |
| WiFi rớt thì sao? | `firmware/src/core/wifi_manager.cpp` (5 giây thử lại một lần) |
| Mạch chạy theo thứ tự nào? | `firmware/src/main.cpp` |
| Backend khởi động thế nào? | `backend/src/index.js` |
| Message MQTT tới thì backend giao cho ai? | `backend/src/core/mqttRouter.js` |
| Web lấy dữ liệu từ backend bằng cách nào? | `backend/src/api/events.js` (gửi), `src/services/backend.js` (nhận) |
| Bấm nút trên web thì lệnh đi đâu? | `src/services/device.js` -> `backend/src/api/routes.js` -> `features/*/...backend.js` (hàm `send...`) |
| Web chọn dữ liệu thật hay mô phỏng ở đâu? | `src/config.js` (`BACKEND_URL`, `LIVE`), `src/main.js` |
| Dữ liệu được lưu ở đâu, bảng gì? | `backend/src/storage/schema.sql` (bảng), `storage/db.js` (kết nối), `storage/history.js` (ghi/đọc) |
| Tính năng nào lưu cái gì? | Hàm `saveEvent(...)` / `saveEnvReading(...)` trong từng file `features/*/...backend.js` |
| Deploy ở đâu? | `render.yaml` (backend), `docs/deploy.md` |

## 3. Luồng dữ liệu (ví dụ có xe đỗ vào ô A1)

```
parking_feature.cpp   đọc Hall LOW -> publish garage/slot/A1 {"occupied":true,"field":135}
        |  MQTT
mqttRouter.js         topic "slot" -> handleSlotMessage() trong parking.backend.js
parking.backend.js    lưu trạng thái ô A1, trả về để đẩy lên web
events.js             broadcast("slot", ...) tới mọi trình duyệt đang mở (SSE)
        |  HTTP (SSE)
src/services/backend.js   nhận sự kiện "slot" -> setOccupied('A1', true) trong logic/parking.js
store.js -> views         sơ đồ bãi tô ô A1 có xe, ghi nhật ký
```

## 4. Luồng lệnh (ví dụ bấm bật quạt trên web)

```
FanPanel (web)        bấm công tắc -> toggleFanManual() trong logic/fan.js
device.js             sendCommand({fan:true}) -> POST /api/cmd/fan {"on":true}
routes.js             -> sendFanOn(true) trong fan.backend.js
fan.backend.js        publish garage/cmd/fan {"on":true}
        |  MQTT
fan_feature.cpp       fanHandleCommand(): chuyển chỉnh tay, bật quạt (GPIO 14), publish garage/fan/state
        |  MQTT -> backend -> SSE
logic/fan.js          applyFanState(): web hiện "Đang chạy" theo trạng thái ESP32 báo lại
```

Web chỉ tin trạng thái ESP32 báo lại, không tự cho là lệnh đã chạy xong.

## 5. Ý chính nên nói

- **An toàn chạy trên ESP32, không phụ thuộc mạng.** `fire_feature.cpp` và `fan_feature.cpp` tự bật còi, đèn đỏ và quạt khi vượt ngưỡng. Mất WiFi, tắt backend hay đóng web thì vẫn chạy.
- **Tắt báo cháy nhưng chỉ số vẫn cao** (`suppressed`): ESP32 tạm không báo lại cho tới khi chỉ số về mức an toàn, tránh vừa tắt đã kêu lại.
- **Phát hiện mất kết nối bằng MQTT Last Will.** Khi kết nối, ESP32 đăng ký sẵn với broker tin `"offline"` trên `garage/device/<id>/status`. ESP32 mất điện thì broker tự gửi tin đó, không cần ESP32 còn sống.
- **Retain.** Các topic trạng thái (ô đỗ, đèn, quạt, báo cháy, online) gửi kèm cờ retain, nên backend khởi động sau vẫn nhận ngay trạng thái hiện tại.
- **Vòng lặp không chặn.** Mọi tính năng dùng `millis()` để đọc theo chu kỳ, không dùng `delay()`. Riêng siêu âm có timeout 25 ms để `pulseIn` không treo vòng lặp.
- **Bật/tắt tính năng theo mạch.** `FEATURE_*_ENABLED` trong `config.h` cho phép cùng một code chạy trên ESP32 trung tâm hoặc ESP32 bãi xe.
- **Giá trị MQ là ADC, không phải ppm.** ESP32 đọc ADC 12 bit (2^12 = 4096 mức, 0..4095). Muốn ra ppm phải hiệu chuẩn điện trở R0 trong không khí sạch, mô hình chưa làm nên web ghi đơn vị "ADC".
- **Quạt có 2 ngưỡng (độ trễ ngưỡng):** bật khi MQ-2 hoặc MQ-135 >= 1600, chỉ tắt khi cả hai <= 1200. Nếu dùng chung một ngưỡng thì giá trị dao động quanh 1600 sẽ làm quạt bật tắt liên tục.
- **Báo cháy dùng OR:** chỉ cần một điều kiện (IR, nút, MQ-2 >= 2800, nhiệt độ >= 55 °C) là báo. Nhiệt độ chỉ tính khi DHT11 đã đọc được (`isnan`).
- **Siêu âm chia 2:** sóng đi từ cảm biến tới vật rồi phản xạ về, `cm = thời_gian_µs × 0.0343 / 2`.
- **Vì sao Web không nối thẳng MQTT mà qua Backend:** backend giữ trạng thái và kiểm tra lệnh sai định dạng trước khi gửi xuống mạch (`routes.js`). Trình duyệt chỉ cần HTTP, không cần mở cổng WebSocket của broker.
- **Lưu trữ:** mỗi file tính năng tự quyết định lưu gì (xe vào/ra, bắt đầu/kết thúc báo cháy...), chỉ lưu khi trạng thái thật sự đổi. Số liệu môi trường lưu 10 giây một lần chứ không phải mỗi 2 giây, và tự xoá sau 30 ngày để vừa gói 500 MB miễn phí. Database lỗi thì backend vẫn chạy, chỉ không lưu.
- **Vì sao broker và backend lên cloud:** ESP32 và backend đều nối ra HiveMQ Cloud qua TLS (cổng 8883, `MQTT_USE_TLS` trong `secrets.h`), nên không cần chung mạng LAN với laptop.
- **Vì sao dùng SSE:** dữ liệu chủ yếu đi một chiều từ mạch lên web. SSE là HTTP thường, trình duyệt tự kết nối lại khi mất. Lệnh ít, nên gửi bằng POST là đủ.
