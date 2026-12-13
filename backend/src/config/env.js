/**
 * Biến môi trường của Backend (đọc từ file backend/.env nếu có).
 * Copy backend/.env.example thành backend/.env rồi sửa giá trị.
 */
try {
  process.loadEnvFile(new URL('../../.env', import.meta.url));
} catch {
  // Không có file .env thì dùng giá trị mặc định bên dưới
}

export const MQTT_URL = process.env.MQTT_URL || 'mqtt://localhost:1883';
export const MQTT_USERNAME = process.env.MQTT_USERNAME || '';
export const MQTT_PASSWORD = process.env.MQTT_PASSWORD || '';
// Render / dịch vụ cloud tự đặt PORT; chạy trên máy dùng HTTP_PORT
export const HTTP_PORT = Number(process.env.PORT || process.env.HTTP_PORT || 3001);

// Lưu trữ lịch sử (Postgres). Để trống thì không lưu.
export const DATABASE_URL = process.env.DATABASE_URL || '';
export const ENV_SAVE_INTERVAL_MS = Number(process.env.ENV_SAVE_INTERVAL_MS || 10000); // 10 giây lưu 1 lần
export const RETENTION_DAYS = Number(process.env.RETENTION_DAYS || 30);                 // giữ 30 ngày

// Đăng nhập: khoá ký token. Không đặt thì tự sinh mỗi lần chạy (khởi động lại backend là phải đăng nhập lại)
export const AUTH_SECRET = process.env.AUTH_SECRET || (await import('node:crypto')).randomBytes(32).toString('hex');
if (!process.env.AUTH_SECRET) console.warn('[AUTH] Chưa đặt AUTH_SECRET, dùng khoá tạm (khởi động lại là mất phiên đăng nhập)');
export const AUTH_TOKEN_DAYS = Number(process.env.AUTH_TOKEN_DAYS || 7);

// Chatbot (Google Gemini). Để trống GEMINI_API_KEY thì chatbot báo chưa cấu hình
export const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

// Email báo cáo hằng ngày (Gmail + mật khẩu ứng dụng). Để trống thì không gửi email
export const SMTP_HOST = process.env.SMTP_HOST || 'smtp.gmail.com';
export const SMTP_PORT = Number(process.env.SMTP_PORT || 465);
export const SMTP_USER = process.env.SMTP_USER || '';
export const SMTP_PASS = (process.env.SMTP_PASS || '').replace(/\s+/g, ''); // mật khẩu ứng dụng Gmail có dấu cách thì bỏ đi
export const REPORT_TIME = /^\d{1,2}:\d{2}$/.test(process.env.REPORT_TIME || '') ? process.env.REPORT_TIME : '20:00';
export const TIME_ZONE = process.env.TIME_ZONE || 'Asia/Ho_Chi_Minh';
