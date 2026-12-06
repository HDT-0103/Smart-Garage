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
