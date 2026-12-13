-- Bảng lưu dữ liệu của Smart Garage (Postgres). Backend tự chạy file này khi khởi động.

-- Số liệu môi trường (DHT11 + MQ-2 + MQ-135), lưu thưa theo ENV_SAVE_INTERVAL_MS để tiết kiệm dung lượng
-- gas (MQ-2) và air (MQ-135) là giá trị ADC thô 0..4095
CREATE TABLE IF NOT EXISTS env_readings (
  id   BIGSERIAL PRIMARY KEY,
  t    TIMESTAMPTZ NOT NULL DEFAULT now(),
  temp REAL NOT NULL,
  hum  REAL NOT NULL,
  gas  INTEGER NOT NULL,
  air  INTEGER
);
ALTER TABLE env_readings ADD COLUMN IF NOT EXISTS air INTEGER; -- cho database tạo từ bản cũ
ALTER TABLE env_readings
  ADD COLUMN IF NOT EXISTS ir INTEGER,
  ALTER COLUMN temp DROP NOT NULL,
  ALTER COLUMN hum DROP NOT NULL;
CREATE INDEX IF NOT EXISTS env_readings_t_idx ON env_readings (t);

-- Mọi sự kiện thay đổi trạng thái và lệnh điều khiển, mỗi tính năng tự ghi phần của mình
--   feature: parking | lighting | fan | fire | devices
--   action:  vd 'car_in', 'car_out', 'state', 'alarm_on', 'alarm_off', 'online', 'offline', 'command'
--   target:  mã ô (A1), mã ESP32 (main)... hoặc NULL
CREATE TABLE IF NOT EXISTS events (
  id      BIGSERIAL PRIMARY KEY,
  t       TIMESTAMPTZ NOT NULL DEFAULT now(),
  feature TEXT NOT NULL,
  action  TEXT NOT NULL,
  target  TEXT,
  data    JSONB
);
CREATE INDEX IF NOT EXISTS events_t_idx ON events (t);
CREATE INDEX IF NOT EXISTS events_feature_t_idx ON events (feature, t);

-- Tài khoản đăng nhập web (mật khẩu băm scrypt). Xem thêm supabase/migrations/
CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  phone         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ
);

-- Tài khoản đã thực hiện thao tác (NULL = hệ thống tự động)
ALTER TABLE events ADD COLUMN IF NOT EXISTS user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS events_user_t_idx ON events (user_id, t) WHERE user_id IS NOT NULL;
