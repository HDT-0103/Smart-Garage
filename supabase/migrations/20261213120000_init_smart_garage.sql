-- Smart Garage: toàn bộ bảng trên Supabase (Postgres).
-- Đẩy lên bằng: supabase db push   (backend/src/storage/schema.sql cũng tạo các bảng này nếu chưa có)

-- Số liệu môi trường (DHT11 + MQ-2 + MQ-135). gas, air là giá trị ADC thô 0..4095
CREATE TABLE IF NOT EXISTS public.env_readings (
  id   BIGSERIAL PRIMARY KEY,
  t    TIMESTAMPTZ NOT NULL DEFAULT now(),
  temp REAL NOT NULL,
  hum  REAL NOT NULL,
  gas  INTEGER NOT NULL,
  air  INTEGER
);
CREATE INDEX IF NOT EXISTS env_readings_t_idx ON public.env_readings (t);

-- Sự kiện thay đổi trạng thái và lệnh điều khiển
CREATE TABLE IF NOT EXISTS public.events (
  id      BIGSERIAL PRIMARY KEY,
  t       TIMESTAMPTZ NOT NULL DEFAULT now(),
  feature TEXT NOT NULL,
  action  TEXT NOT NULL,
  target  TEXT,
  data    JSONB
);
CREATE INDEX IF NOT EXISTS events_t_idx ON public.events (t);
CREATE INDEX IF NOT EXISTS events_feature_t_idx ON public.events (feature, t);

-- Tài khoản đăng nhập web. Mật khẩu chỉ lưu dạng băm (scrypt), không lưu mật khẩu gốc.
--   email: chữ thường; phone: dạng 0xxxxxxxxx (10 số)
CREATE TABLE IF NOT EXISTS public.users (
  id            BIGSERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  phone         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ
);

-- Bật RLS và không tạo policy nào: API công khai của Supabase (anon key) không đọc/ghi được các bảng này.
-- Chỉ backend (kết nối thẳng Postgres bằng DATABASE_URL) mới truy cập được.
ALTER TABLE public.env_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users        ENABLE ROW LEVEL SECURITY;
