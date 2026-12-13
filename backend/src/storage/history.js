/**
 * Ghi và đọc lịch sử. Các file tính năng gọi saveEnvReading() / saveEvent(),
 * API lịch sử (api/routes.js) gọi getEnvHistory() / getEvents().
 */
import { query, isDbEnabled } from './db.js';
import { ENV_SAVE_INTERVAL_MS, RETENTION_DAYS } from '../config/env.js';

let lastEnvSaved = 0;

/** Lưu số liệu môi trường, tối đa một bản ghi mỗi ENV_SAVE_INTERVAL_MS. */
export function saveEnvReading({ t, temp, hum, gas, air, ir }) {
  if (!isDbEnabled() || t - lastEnvSaved < ENV_SAVE_INTERVAL_MS) return;
  lastEnvSaved = t;
  query('INSERT INTO env_readings (t, temp, hum, gas, air, ir) VALUES (to_timestamp($1 / 1000.0), $2, $3, $4, $5, $6)',
    [t, temp, hum, gas, air ?? null, ir ?? null]);
}

/**
 * Lưu một sự kiện.
 * @param {string} feature  parking | lighting | fan | fire | devices | config | auth
 * @param {string} action   vd car_in, alarm_on, command, login
 * @param {string|null} target  mã ô / mã thiết bị
 * @param {object} [data]
 * @param {number|null} [userId]  tài khoản đã thao tác; null = hệ thống tự động
 */
export function saveEvent(feature, action, target = null, data = null, userId = null) {
  if (!isDbEnabled()) return;
  // Thời điểm lấy ngay lúc xảy ra, không đợi tới lúc database ghi xong (thứ tự luôn đúng)
  return query(`INSERT INTO events (t, feature, action, target, data, user_id)
                VALUES (to_timestamp($1 / 1000.0), $2, $3, $4, $5, $6)`,
    [Date.now(), feature, action, target, data ? JSON.stringify(data) : null, userId]);
}

/** Thao tác của người dùng (lệnh điều khiển, đổi ngưỡng, đăng nhập...), kèm email người thực hiện. */
export async function getAudit({ userId = null, limit = 100 } = {}) {
  const res = await query(
    `SELECT e.id, (extract(epoch FROM e.t) * 1000)::bigint AS t, e.feature, e.action, e.target, e.data,
            e.user_id, u.email, u.phone
       FROM events e LEFT JOIN users u ON u.id = e.user_id
      WHERE (e.action = 'command' OR e.feature = 'auth')
        AND ($1::bigint IS NULL OR e.user_id = $1)
      ORDER BY e.t DESC LIMIT $2`,
    [userId, limit]);
  return (res?.rows ?? []).map(r => ({ ...r, t: Number(r.t), user_id: r.user_id == null ? null : Number(r.user_id) }));
}

/** Danh sách tài khoản (cho bộ lọc nhật ký thao tác). */
export async function getUsers() {
  const res = await query('SELECT id, email, phone, created_at, last_login_at FROM users ORDER BY created_at');
  return (res?.rows ?? []).map(r => ({ ...r, id: Number(r.id) }));
}

/** Bộ ngưỡng gần nhất đã gửi xuống ESP32 (để ghi giá trị trước / sau khi đổi). */
export async function getLastConfig() {
  const res = await query(
    `SELECT data FROM events WHERE feature = 'config' AND action = 'command' ORDER BY t DESC LIMIT 1`);
  return res?.rows?.[0]?.data?.after ?? null;
}

/** Số liệu môi trường trong `minutes` phút gần nhất (cũ -> mới). */
export async function getEnvHistory(minutes = 60, limit = 2000) {
  const res = await query(
    `SELECT (extract(epoch FROM t) * 1000)::bigint AS t, temp, hum, gas, air, ir
       FROM env_readings WHERE t > now() - make_interval(mins => $1)
      ORDER BY t DESC LIMIT $2`,
    [minutes, limit]);
  return (res?.rows ?? []).reverse().map(r => ({ ...r, t: Number(r.t) }));
}

/** Sự kiện mới nhất, lọc theo tính năng nếu có. */
export async function getEvents({ feature = null, limit = 100 } = {}) {
  const res = await query(
    `SELECT id, (extract(epoch FROM t) * 1000)::bigint AS t, feature, action, target, data
       FROM events WHERE ($1::text IS NULL OR feature = $1)
      ORDER BY t DESC LIMIT $2`,
    [feature, limit]);
  return (res?.rows ?? []).map(r => ({ ...r, t: Number(r.t) }));
}

/** Xoá dữ liệu cũ hơn RETENTION_DAYS ngày để không vượt dung lượng gói miễn phí. */
export async function deleteOldData() {
  await query('DELETE FROM env_readings WHERE t < now() - make_interval(days => $1)', [RETENTION_DAYS]);
  await query('DELETE FROM events WHERE t < now() - make_interval(days => $1)', [RETENTION_DAYS]);
}
