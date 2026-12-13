-- Thời điểm số điện thoại được xác minh với Twilio (tài khoản Twilio dùng thử chỉ gửi SMS tới số đã xác minh).
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;
