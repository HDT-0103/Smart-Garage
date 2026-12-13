-- Bỏ tính năng SMS (Twilio): không cần lưu trạng thái xác minh số điện thoại nữa.
ALTER TABLE public.users DROP COLUMN IF EXISTS phone_verified_at;
