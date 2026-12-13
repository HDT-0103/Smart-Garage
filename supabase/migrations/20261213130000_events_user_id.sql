-- Ghi lại tài khoản đã thực hiện thao tác (lệnh điều khiển, đổi ngưỡng, đăng nhập...).
-- NULL = hệ thống tự động (ESP32 tự bật quạt, xe vào/ra...).
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS user_id BIGINT REFERENCES public.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS events_user_t_idx ON public.events (user_id, t) WHERE user_id IS NOT NULL;
