/**
 * Ghi và đọc lịch sử. Các file tính năng gọi saveEnvReading() / saveEvent(),
 * API lịch sử (api/routes.js) gọi getEnvHistory() / getEvents().
 */
import { query, isDbEnabled } from './db.js';
import { ENV_SAVE_INTERVAL_MS, RETENTION_DAYS } from '../config/env.js';

let lastEnvSaved = 0;

/** Lưu số liệu môi trường, tối đa một bản ghi mỗi ENV_SAVE_INTERVAL_MS. */
export function saveEnvReading({ t, temp, hum, gas, air }) {
  if (!isDbEnabled() || t - lastEnvSaved < ENV_SAVE_INTERVAL_MS) return;
  lastEnvSaved = t;
  query('INSERT INTO env_readings (t, temp, hum, gas, air) VALUES (to_timestamp($1 / 1000.0), $2, $3, $4, $5)',
    [t, temp, hum, gas, air ?? null]);
}

/**
 * Lưu một sự kiện.
 * @param {string} feature  parking | lighting | fan | fire | devices
 * @param {string} action   vd car_in, alarm_on, command
 * @param {string|null} target  mã ô / mã thiết bị
 * @param {object} [data]
 */
export function saveEvent(feature, action, target = null, data = null) {
  if (!isDbEnabled()) return;
  query('INSERT INTO events (feature, action, target, data) VALUES ($1, $2, $3, $4)',
    [feature, action, target, data ? JSON.stringify(data) : null]);
}

/** Số liệu môi trường trong `minutes` phút gần nhất (cũ -> mới). */
export async function getEnvHistory(minutes = 60, limit = 2000) {
  const res = await query(
    `SELECT (extract(epoch FROM t) * 1000)::bigint AS t, temp, hum, gas, air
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
