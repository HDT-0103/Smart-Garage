/**
 * Kết nối cơ sở dữ liệu Postgres (Supabase, Neon hoặc Postgres trên máy đều được).
 * Không đặt DATABASE_URL thì backend vẫn chạy bình thường, chỉ không lưu lịch sử.
 */
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { DATABASE_URL } from '../config/env.js';

let pool = null;

export const isDbEnabled = () => pool !== null;

/** Kết nối và tạo bảng nếu chưa có (chạy schema.sql). */
export async function initDb() {
  if (!DATABASE_URL) {
    console.warn('[DB] Chưa đặt DATABASE_URL, bỏ qua lưu trữ lịch sử');
    return false;
  }
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(DATABASE_URL);
  pool = new pg.Pool({
    connectionString: DATABASE_URL,
    ssl: local ? false : { rejectUnauthorized: false }, // dịch vụ cloud bắt buộc SSL
    max: 3,
  });
  pool.on('error', err => console.error('[DB] Lỗi kết nối:', err.message));

  try {
    const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
    await pool.query(schema);
    console.log('[DB] Đã kết nối cơ sở dữ liệu');
    return true;
  } catch (err) {
    console.error('[DB] Không kết nối được, tắt lưu trữ:', err.message || err.code);
    await pool.end().catch(() => {});
    pool = null;
    return false;
  }
}

/** Chạy một câu SQL có tham số ($1, $2...). Lỗi chỉ ghi log, không làm sập backend. */
export async function query(sql, params = []) {
  if (!pool) return null;
  try {
    return await pool.query(sql, params);
  } catch (err) {
    console.error('[DB] Lỗi truy vấn:', err.message);
    return null;
  }
}
