# Deploy lên mạng (chạy không cần laptop)

```
ESP32 --MQTT TLS--> HiveMQ Cloud <--MQTT TLS-- Backend trên Render --SQL--> Supabase Postgres
                                                   |  ^
                                         SSE (dữ liệu)  POST (lệnh)
                                                   v  |
                                           Web trên Vercel
```

| Phần | Dịch vụ (gói miễn phí) | Vì sao |
|---|---|---|
| MQTT broker | HiveMQ Cloud Serverless | Laptop không cần bật Mosquitto, ESP32 ở đâu có WiFi cũng kết nối được |
| Backend | Render Web Service | Chạy được tiến trình Node.js luôn mở (giữ kết nối MQTT và SSE), deploy thẳng từ GitHub |
| Database | Supabase Postgres | 500 MB, có giao diện bảng để xem dữ liệu khi vấn đáp |
| Web | Vercel (đang dùng) | Không đổi |

Không dùng Vercel cho backend vì backend phải giữ kết nối MQTT liên tục. Vercel Functions chỉ chạy theo từng request, còn Vercel Daemons (đang beta) ở gói Hobby chỉ đủ chạy khoảng 17 ngày mỗi tháng.

Làm theo đúng thứ tự dưới đây. Mỗi bước tạo tài khoản bạn tự làm trên trang của dịch vụ đó.

## Bước 1. HiveMQ Cloud (broker)

1. Vào console.hivemq.cloud, đăng ký, tạo cluster **Serverless** (Free).
2. Trong cluster, mở **Access Management** và tạo một tài khoản (username + password) có quyền Publish and Subscribe.
3. Trong **Overview**, ghi lại **Cluster URL** (dạng `xxxx.s1.eu.hivemq.cloud`), cổng TLS là `8883`.

Thử nhanh từ laptop: đặt trong `backend/.env`

```
MQTT_URL=mqtts://xxxx.s1.eu.hivemq.cloud:8883
MQTT_USERNAME=<username>
MQTT_PASSWORD=<password>
```

Sau đó chạy `npm run dev` và `npm run fake-esp32` trong `backend/`. Log in ra `[MQTT] Đã kết nối broker` là được.

## Bước 2. Supabase (database)

1. Vào supabase.com, tạo project, đặt mật khẩu database (ghi lại). Chọn region Singapore cho gần.
2. Bấm **Connect** ở đầu trang, chọn tab **Session pooler**, copy connection string:
   `postgresql://postgres.<ref>:<mật-khẩu>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`
   Dùng Session pooler, không dùng Direct connection, vì Render gói miễn phí chỉ có IPv4.
3. Không cần tạo bảng: lần chạy đầu tiên backend tự chạy `backend/src/storage/schema.sql`.

Thử từ laptop: thêm `DATABASE_URL=...` vào `backend/.env`, chạy lại backend. Log in ra `[DB] Đã kết nối cơ sở dữ liệu`, và trong Supabase -> **Table Editor** sẽ thấy 2 bảng `env_readings`, `events`.

## Bước 3. Render (backend)

1. Push code lên GitHub (repo đã có `render.yaml` ở thư mục gốc).
2. Vào render.com, đăng nhập bằng GitHub, chọn **New** -> **Blueprint**, rồi chọn repo `Smart-Garage`.
3. Render hỏi các biến bí mật: điền `MQTT_URL`, `MQTT_USERNAME`, `MQTT_PASSWORD` (bước 1) và `DATABASE_URL` (bước 2). Bấm **Apply**.
4. Chờ deploy xong, mở `https://<tên-service>.onrender.com/api/health`. Thấy `{"ok":true,"broker":true,"db":true}` là xong.

**Gói miễn phí của Render tự tắt service sau 15 phút không có request nào**, khi đó không nhận và không lưu dữ liệu MQTT. Lần mở tiếp theo phải chờ khoảng 1 phút để service khởi động lại. Muốn chạy liên tục để lưu đủ dữ liệu thì dùng cron-job.org (miễn phí): tạo job gọi `https://<tên-service>.onrender.com/api/health` mỗi 10 phút. 750 giờ miễn phí mỗi tháng đủ cho 1 service chạy cả tháng.

## Bước 4. ESP32 nối HiveMQ

Sửa `firmware/include/secrets.h`:

```cpp
#define MQTT_HOST       "xxxx.s1.eu.hivemq.cloud"
#define MQTT_PORT       8883
#define MQTT_USE_TLS    1
#define MQTT_USER       "<username>"
#define MQTT_PASS       "<password>"
```

Build + Upload lại. Serial Monitor in ra `[MQTT] Kết nối thành công!` là được.

## Bước 5. Web trên Vercel dùng backend thật

Có 2 cách:

- **Giữ bản deploy chạy mô phỏng**, chỉ mở dữ liệu thật khi cần: `https://<app>.vercel.app/?backend=https://<tên-service>.onrender.com`. Trình duyệt nhớ lựa chọn này, mở `?backend=off` để quay lại mô phỏng.
- **Mặc định dữ liệu thật cho mọi người**: Vercel -> Project -> **Settings** -> **Environment Variables**, thêm `VITE_BACKEND_URL` = `https://<tên-service>.onrender.com` (môi trường Production), rồi **Redeploy**.

Backend giờ có HTTPS nên trang Vercel gọi được trên mọi trình duyệt, không còn bị chặn như khi gọi `http://localhost`.

## Xem dữ liệu đã lưu

- Supabase -> **Table Editor**: xem trực tiếp bảng `env_readings` và `events`.
- Supabase -> **SQL Editor**, ví dụ đếm lượt xe vào từng ô hôm nay:
  ```sql
  SELECT target AS o, count(*) AS luot_xe_vao
    FROM events
   WHERE feature = 'parking' AND action = 'car_in' AND t > current_date
   GROUP BY target ORDER BY luot_xe_vao DESC;
  ```
- API backend:
  - `GET /api/history/env?minutes=60`: số liệu môi trường 60 phút gần nhất
  - `GET /api/history/events?feature=fire&limit=50`: sự kiện báo cháy. `feature` là `parking`, `lighting`, `fan`, `fire` hoặc `devices`; bỏ trống thì lấy tất cả.

## Lưu cái gì, khi nào

| Bảng | Dữ liệu | Ghi lúc nào | File ghi |
|---|---|---|---|
| `env_readings` | nhiệt độ, độ ẩm, gas (MQ-2), air (MQ-135) | 10 giây một bản ghi (`ENV_SAVE_INTERVAL_MS`) | `features/environment/environment.backend.js` |
| `events` | `parking` car_in / car_out | xe vào, ra ô | `features/parking/parking.backend.js` |
| | `lighting` state / command | đèn đổi trạng thái, lệnh từ web | `features/lighting/lighting.backend.js` |
| | `fan` state / command | quạt đổi trạng thái, lệnh từ web | `features/fan/fan.backend.js` |
| | `fire` alarm_on / alarm_off / command | bắt đầu, kết thúc báo cháy (cause: gas, temp, button, ir), tắt từ web | `features/fire/fire.backend.js` |
| | `devices` online / offline | ESP32 kết nối, mất kết nối | `features/devices/devices.backend.js` |

Dữ liệu cũ hơn 30 ngày (`RETENTION_DAYS`) được tự xoá mỗi ngày để không vượt 500 MB. Tin MQTT retained nhận lại sau mỗi lần backend khởi động không bị ghi trùng.
