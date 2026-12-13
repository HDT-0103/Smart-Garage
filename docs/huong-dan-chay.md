# Hướng dẫn chạy dự án từ đầu

Tài liệu này dành cho người mới clone dự án về máy. Làm lần lượt từ trên xuống. Các lệnh viết cho **Windows** (PowerShell hoặc Git Bash). macOS ghi chú riêng ở từng bước.

Có 2 cách chạy:

| Cách | Cần gì | Dùng khi |
|---|---|---|
| **A. Chỉ xem web (mô phỏng)** | Node.js | Xem giao diện, demo không có mạch |
| **B. Chạy cả hệ thống thật** | Node.js, Mosquitto, Arduino IDE, mạch ESP32 | Demo với mô hình thật |

---

## 1. Cài phần mềm (làm một lần)

| Phần mềm | Phiên bản | Tải ở đâu | Dùng cho |
|---|---|---|---|
| **Node.js** | 20.12 trở lên (khuyên dùng 22 LTS) | https://nodejs.org | Web và backend |
| **Git** | bản mới | https://git-scm.com | Lấy code |
| **Mosquitto** | 2.x | https://mosquitto.org/download | MQTT broker (chỉ cách B) |
| **Arduino IDE** | 2.x | https://www.arduino.cc/en/software | Nạp code ESP32 (chỉ cách B) |
| Driver USB của ESP32 | CP210x hoặc CH340 (tuỳ board) | Silicon Labs / WCH | Máy nhận cổng COM của ESP32 |

Kiểm tra sau khi cài:

```bash
node -v      # v20.12 trở lên
npm -v
git --version
```

macOS: `brew install node mosquitto`.

## 2. Lấy code

```bash
git clone https://github.com/HDT-0103/Smart-Garage.git
cd Smart-Garage
git switch Huy          # nhánh có firmware 2 ô đỗ và giao diện mới
```

## 3. Cách A: chỉ chạy web (mô phỏng)

```bash
npm install
npm run dev
```

Mở địa chỉ Vite in ra (thường là http://localhost:5173). Web tự sinh dữ liệu, ở cuối trang có thanh **Mô phỏng** để bấm thử: xe vào, xe ra, rò rỉ gas, IR phát hiện lửa, mất kết nối ESP32.

Thư viện web (tự cài bằng `npm install`, không cần cài tay):

| Thư viện | Dùng cho |
|---|---|
| `vite` | Chạy thử và build web |
| `three` | Mô hình 3D hầm xe ở tab Tổng quan |
| `@fontsource/be-vietnam-pro`, `@fontsource/space-grotesk` | Phông chữ |
| `@phosphor-icons/web` | Biểu tượng |

Build bản chạy thật: `npm run build`, kết quả nằm trong `dist/`.

Mô hình 3D có nút **Chất lượng cao / Tiết kiệm** ở góc trên. Máy yếu hoặc điện thoại tự chọn Tiết kiệm. Có thể ép bằng địa chỉ: `?g3d=high` hoặc `?g3d=low`.

## 4. Cách B: chạy cả hệ thống thật

Thứ tự: **broker → backend → nạp ESP32 → web**. Laptop và ESP32 phải cùng một mạng WiFi.

### 4.1. MQTT broker (Mosquitto)

Mở terminal ở thư mục gốc dự án:

```bash
# Windows
"C:\Program Files\mosquitto\mosquitto.exe" -c backend/mosquitto/mosquitto.conf -v
# macOS
mosquitto -c backend/mosquitto/mosquitto.conf -v
```

Thấy dòng `Opening ipv4 listen socket on port 1883` là được. Để nguyên cửa sổ này.

Lỗi hay gặp trên Windows:

- **Báo cổng 1883 đã bị dùng:** dịch vụ Mosquitto cài sẵn đang chạy, nhưng chỉ nghe trong máy (ESP32 không vào được). Mở PowerShell **Run as Administrator**: `Stop-Service mosquitto; Set-Service mosquitto -StartupType Manual`, rồi chạy lại lệnh trên.
- **ESP32 không kết nối được broker:** cho phép cổng 1883 qua tường lửa. PowerShell Administrator:
  `New-NetFirewallRule -DisplayName "Mosquitto MQTT 1883" -Direction Inbound -Protocol TCP -LocalPort 1883 -Action Allow`

### 4.2. Backend

Mở terminal thứ hai:

```bash
cd backend
cp .env.example .env      # Windows PowerShell: copy .env.example .env
npm install
npm run dev
```

Mở http://localhost:3001/api/status, thấy dữ liệu JSON là backend chạy. Không cần sửa `.env` khi dùng Mosquitto trên laptop. `DATABASE_URL` để trống thì backend vẫn chạy, chỉ không lưu lịch sử.

Chưa có mạch: chạy thêm `npm run fake-esp32` trong thư mục `backend` để giả một ESP32 (phím `g` rò rỉ gas, `i` có lửa, `c` xe vào/ra, `m` có người).

### 4.3. Nạp code ESP32 bằng Arduino IDE

**Cài board ESP32 (một lần):**

1. Arduino IDE → **File → Preferences → Additional boards manager URLs**, dán:
   `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
2. **Tools → Board → Boards Manager**, tìm `esp32` (của Espressif Systems), bấm Install.

**Cài thư viện (một lần)**, ở **Sketch → Include Library → Manage Libraries**:

| Thư viện | Tác giả | Ghi chú |
|---|---|---|
| `PubSubClient` | Nick O'Leary | Kết nối MQTT |
| `ArduinoJson` | Benoit Blanchon | Bản 7.x |
| `DHT sensor library` | Adafruit | Đọc DHT11 |
| `Adafruit Unified Sensor` | Adafruit | DHT cần thư viện này, IDE thường hỏi cài kèm |

`WiFi.h`, `WiFiClientSecure.h` có sẵn trong board ESP32, không cần cài.

**Sửa cấu hình rồi nạp:**

1. Mở [`firmware/SmartGarage_Arduino/SmartGarage_Arduino.ino`](../firmware/SmartGarage_Arduino/SmartGarage_Arduino.ino).
2. Sửa Phần 1 ở đầu file:
   - `WIFI_SSID`, `WIFI_PASS`: tên và mật khẩu WiFi (ESP32 chỉ dùng WiFi 2.4 GHz).
   - `MQTT_HOST`: IP của laptop chạy Mosquitto. Xem bằng lệnh `ipconfig`, dòng **IPv4 Address** của card WiFi (ví dụ `192.168.1.13`).
3. **Tools → Board** chọn `ESP32 Dev Module`. **Tools → Port** chọn cổng COM của ESP32.
4. Bấm **Upload**. Nếu kẹt ở `Connecting....`, giữ nút **BOOT** trên board cho đến khi bắt đầu nạp.
5. Mở **Tools → Serial Monitor**, chọn tốc độ **115200**. Thấy WiFi và MQTT kết nối, cứ 2 giây in một bảng số liệu và phần "PHÁN ĐOÁN & THAO TÁC".

**Không commit file `.ino` khi đã điền mật khẩu WiFi thật.** Trả về `YOUR_WIFI_NAME` / `YOUR_WIFI_PASSWORD` trước khi commit.

Dùng PlatformIO thay Arduino IDE: mở thư mục `firmware/` bằng VS Code có extension PlatformIO, copy `include/secrets.example.h` thành `include/secrets.h` rồi điền WiFi và MQTT, bấm Upload. Thư viện được khai báo sẵn trong `platformio.ini`.

### 4.4. Mở web ở chế độ dữ liệu thật

```bash
npm run dev
```

Mở `http://localhost:5173/?backend=http://localhost:3001`. Chip góc trên bên phải đổi thành **Dữ liệu thật** và chip thiết bị báo ESP32 online. Web nhớ địa chỉ backend. Mở `?backend=off` để quay lại mô phỏng.

## 5. Mỗi lần chạy lại

Mở 3 cửa sổ terminal ở thư mục dự án:

```bash
# 1. Broker
"C:\Program Files\mosquitto\mosquitto.exe" -c backend/mosquitto/mosquitto.conf -v
# 2. Backend
cd backend && npm run dev
# 3. Web
npm run dev
```

Cắm điện ESP32 (đã nạp code). Nếu IP laptop đổi (đổi mạng WiFi), sửa lại `MQTT_HOST` và nạp lại code.

## 6. Hiệu chỉnh cảm biến

| Cảm biến | Cách chỉnh |
|---|---|
| IR phát hiện lửa (GPIO 32) | Nối AO vào GPIO 32, GND chung và cấp cảm biến từ 3V3 theo sơ đồ mạch. Mở **An toàn → Cảm biến lửa IR** để xem biểu đồ mức IR. AO của module giảm khi có tín hiệu IR. ESP32 tính mức IR bằng 4095 trừ ADC thô và bật báo cháy khi mức IR > 2500 (ADC thô < 1595). Serial Monitor (115200 baud) của bản Arduino hiển thị cả hai giá trị. |
| MQ-2, MQ-135 | Cần làm nóng 1-2 phút sau khi cấp nguồn. Giá trị là ADC 0-4095, chưa đổi ra ppm. |
| Siêu âm (đèn) | Đèn sáng khi có vật cách 2-20 cm, giữ sáng 3 giây sau lần phát hiện cuối (`LIGHT_MAX_CM`, `lightHoldMs`). |
| Ngưỡng gas, nhiệt độ | Chỉnh trong tab **Cài đặt** trên web. Web gửi xuống ESP32 qua `garage/cmd/config`. ESP32 khởi động lại sẽ dùng giá trị mặc định trong code. |

## 7. Gặp lỗi thì xem đâu

| Hiện tượng | Kiểm tra |
|---|---|
| Web báo "Mất kết nối" với backend | Backend còn chạy không, địa chỉ `?backend=` đúng chưa |
| Backend chạy nhưng ESP32 offline | Serial Monitor: WiFi đúng chưa, `MQTT_HOST` có phải IP laptop không, tường lửa đã mở cổng 1883 chưa |
| Serial in toàn ký tự lạ | Chọn tốc độ 115200 |
| Upload báo không tìm thấy cổng | Cài driver CP210x/CH340, đổi cáp USB (cáp chỉ sạc không truyền dữ liệu) |
| IR luôn 4095 | Xem mục 6, cảm biến lửa đọc cao khi không có lửa |
| Mô hình 3D không hiện, chỉ thấy sơ đồ phẳng | Trình duyệt tắt WebGL. Bật tăng tốc phần cứng trong trình duyệt |

Tài liệu liên quan: [ket-noi-thiet-bi.md](ket-noi-thiet-bi.md) (chân GPIO, topic MQTT), [deploy.md](deploy.md) (đưa backend lên mạng), [van-dap.md](van-dap.md) (câu hỏi → file).

## 8. Database Supabase, đăng nhập và chatbot

### 1. Tạo bảng trên Supabase (làm một lần)
Các bảng nằm trong `supabase/migrations/`: `env_readings`, `events`, `users`. Cả ba bảng đều bật RLS, nên chỉ backend truy cập được.

Trên Windows, `npx supabase` hay lỗi `No matching Supabase CLI binary package found for win32-x64`. Hãy cài CLI vào một thư mục riêng:
```powershell
npm install --prefix D:\tools\supabase-cli supabase@latest
$sb = "D:\tools\supabase-cli\node_modules\.bin\supabase.cmd"
& $sb login --token <access token tạo ở supabase.com/dashboard/account/tokens>
& $sb link --project-ref <project-ref>
& $sb db push --remote
```
Bước này không bắt buộc: khi khởi động, backend cũng tự tạo bảng nếu chưa có (`backend/src/storage/schema.sql`).

### 2. Biến môi trường trong `backend/.env`
| Biến | Ý nghĩa |
|---|---|
| `DATABASE_URL` | Supabase → **Connect** → **Session pooler**, thay `[YOUR-PASSWORD]` bằng mật khẩu database |
| `AUTH_SECRET` | Chuỗi ngẫu nhiên để ký phiên đăng nhập. Tạo bằng `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `AUTH_TOKEN_DAYS` | Số ngày giữ đăng nhập (mặc định 7) |
| `GEMINI_API_KEY` | Key Google Gemini (https://aistudio.google.com/apikey) |
| `GEMINI_MODEL` | Mặc định `gemini-3.5-flash-lite` |

Không bao giờ commit `backend/.env`.

### 3. Đăng nhập
- Đăng nhập chỉ bật khi web nối backend thật (`.env.local` có `VITE_BACKEND_URL`, hoặc mở `http://localhost:5173/?backend=http://localhost:3001`). Ở chế độ mô phỏng, web vào thẳng dashboard.
- **Đăng ký:** email, số điện thoại (10 số), mật khẩu (ít nhất 8 ký tự) và nhập lại mật khẩu.
- **Đăng nhập:** email **hoặc** số điện thoại, cùng mật khẩu. Sai 5 lần thì tài khoản bị khoá 5 phút.
- Mật khẩu chỉ được lưu dạng băm (scrypt) trong bảng `users`.
- Các lệnh `/api/cmd/...` và chatbot `/api/chat` bắt buộc phải đăng nhập.

### 4. Chatbot
Nút chat ở góc dưới phải. Backend gọi Gemini và gửi kèm trạng thái hầm xe hiện tại. Chatbot chỉ trả lời câu hỏi, không điều khiển thiết bị.

## 9. Lịch sử thao tác và báo cáo email

**Lịch sử thao tác** (tab Nhật ký): ghi lại tài khoản nào bật/tắt thiết bị, đổi ngưỡng (kèm giá trị trước và sau), đăng nhập, đăng xuất và đăng nhập sai. Dữ liệu nằm trong bảng `events`, cột `user_id`.

**Báo cáo hằng ngày (Gmail)**
1. Dùng một Gmail cá nhân và bật xác minh 2 bước tại https://myaccount.google.com/security.
2. Tạo mật khẩu ứng dụng tại https://myaccount.google.com/apppasswords (mã 16 ký tự).
3. Điền vào `backend/.env`:
   ```
   SMTP_USER=tenban@gmail.com
   SMTP_PASS=abcdefghijklmnop
   REPORT_TIME=20:00
   ```
4. Khởi động lại backend. Báo cáo 24 giờ tự gửi tới email của mọi tài khoản lúc `REPORT_TIME` (giờ Việt Nam). Nút **Gửi báo cáo ngay** nằm ở tab Cài đặt.
