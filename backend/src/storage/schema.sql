-- Bảng lưu dữ liệu của Smart Garage (Postgres). Backend tự chạy file này khi khởi động.

-- Số liệu môi trường (DHT22 + MQ-2), lưu thưa theo ENV_SAVE_INTERVAL_MS để tiết kiệm dung lượng
CREATE TABLE IF NOT EXISTS env_readings (
  id   BIGSERIAL PRIMARY KEY,
  t    TIMESTAMPTZ NOT NULL DEFAULT now(),
  temp REAL NOT NULL,
  hum  REAL NOT NULL,
  gas  INTEGER NOT NULL
);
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
