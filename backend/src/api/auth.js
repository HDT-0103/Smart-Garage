/**
 * Đăng ký / đăng nhập tài khoản web, lưu trong bảng users (Postgres / Supabase).
 *
 *   POST /api/auth/register  { email, phone, password, confirmPassword }
 *   POST /api/auth/login     { identifier, password }   identifier = email hoặc số điện thoại
 *   GET  /api/auth/me        header Authorization: Bearer <token>
 *   POST /api/auth/logout    ghi lại lần đăng xuất (token phía trình duyệt tự xoá)
 *
 * Mọi lần đăng ký / đăng nhập / đăng nhập sai / đăng xuất được lưu vào bảng events (feature = 'auth').
 *
 * Mật khẩu băm bằng scrypt (có sẵn trong Node, không cần thư viện ngoài).
 * Token là chuỗi "dữ liệu.chữ ký" ký HMAC-SHA256 bằng AUTH_SECRET, hết hạn sau AUTH_TOKEN_DAYS ngày.
 */
import { scrypt, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import { AUTH_SECRET, AUTH_TOKEN_DAYS } from '../config/env.js';
import { isDbEnabled, query } from '../storage/db.js';
import { saveEvent } from '../storage/history.js';

const scryptAsync = promisify(scrypt);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^0[35789]\d{8}$/; // số di động Việt Nam 10 số
const MIN_PASSWORD = 8;

// ---------- Chuẩn hoá dữ liệu nhập ----------

export const normEmail = s => String(s ?? '').trim().toLowerCase();

/** "+84 912.345.678" / "84912345678" / "0912 345 678" -> "0912345678" */
export function normPhone(s) {
  let p = String(s ?? '').replace(/[\s.\-()]/g, '');
  if (p.startsWith('+84')) p = '0' + p.slice(3);
  else if (/^84\d{9}$/.test(p)) p = '0' + p.slice(2);
  return p;
}

// ---------- Mật khẩu ----------

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

async function verifyPassword(password, stored) {
  const [algo, saltB64, keyB64] = String(stored).split('$');
  if (algo !== 'scrypt' || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, 'base64');
  const key = await scryptAsync(password, Buffer.from(saltB64, 'base64'), expected.length);
  return timingSafeEqual(key, expected);
}

// ---------- Token ----------

const b64url = buf => Buffer.from(buf).toString('base64url');
const sign = data => createHmac('sha256', AUTH_SECRET).update(data).digest('base64url');

function issueToken(user) {
  const payload = b64url(JSON.stringify({ uid: Number(user.id), exp: Date.now() + AUTH_TOKEN_DAYS * 86400000 }));
  return `${payload}.${sign(payload)}`;
}

/** Đọc header Authorization, trả về { uid } nếu token hợp lệ, không thì null. */
export function verifyAuthHeader(header) {
  const token = String(header ?? '').replace(/^Bearer\s+/i, '');
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const got = Buffer.from(sig);
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return Number.isInteger(data.uid) && data.exp > Date.now() ? { uid: data.uid } : null;
  } catch {
    return null;
  }
}

const publicUser = u => ({ id: Number(u.id), email: u.email, phone: u.phone, createdAt: u.created_at });

// ---------- Chống dò mật khẩu: sai 5 lần thì khoá 5 phút theo tài khoản ----------

const MAX_FAILS = 5, LOCK_MS = 5 * 60 * 1000;
const fails = new Map(); // identifier -> { n, until }

function lockedFor(id) {
  const f = fails.get(id);
  return f && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 1000) : 0;
}
function recordFail(id) {
  const f = fails.get(id) ?? { n: 0, until: 0 };
  f.n += 1;
  if (f.n >= MAX_FAILS) { f.until = Date.now() + LOCK_MS; f.n = 0; }
  fails.set(id, f);
}

// ---------- Xử lý request ----------

const bad = (status, error, field) => ({ status, data: { error, ...(field && { field }) } });
const noDb = () => bad(503, 'Backend chưa nối database (DATABASE_URL), chưa đăng nhập được');

async function register(body) {
  const email = normEmail(body.email);
  const phone = normPhone(body.phone);
  const password = String(body.password ?? '');
  const confirm = String(body.confirmPassword ?? '');

  if (!EMAIL_RE.test(email) || email.length > 254) return bad(400, 'Email không hợp lệ', 'email');
  if (!PHONE_RE.test(phone)) return bad(400, 'Số điện thoại không hợp lệ (10 số, ví dụ 0912345678)', 'phone');
  if (password.length < MIN_PASSWORD) return bad(400, `Mật khẩu cần ít nhất ${MIN_PASSWORD} ký tự`, 'password');
  if (password.length > 128) return bad(400, 'Mật khẩu quá dài (tối đa 128 ký tự)', 'password');
  if (password !== confirm) return bad(400, 'Mật khẩu nhập lại không khớp', 'confirmPassword');
  if (!isDbEnabled()) return noDb();

  const taken = await query('SELECT email, phone FROM users WHERE email = $1 OR phone = $2', [email, phone]);
  if (!taken) return bad(500, 'Lỗi database, thử lại sau');
  if (taken.rows.some(r => r.email === email)) return bad(409, 'Email này đã được đăng ký', 'email');
  if (taken.rows.some(r => r.phone === phone)) return bad(409, 'Số điện thoại này đã được đăng ký', 'phone');

  const res = await query(
    `INSERT INTO users (email, phone, password_hash, last_login_at) VALUES ($1, $2, $3, now())
     ON CONFLICT DO NOTHING RETURNING id, email, phone, created_at`,
    [email, phone, await hashPassword(password)],
  );
  if (!res) return bad(500, 'Lỗi database, thử lại sau');
  if (!res.rows[0]) return bad(409, 'Email hoặc số điện thoại đã được đăng ký');
  const user = res.rows[0];
  saveEvent('auth', 'register', null, null, Number(user.id));
  return { status: 201, data: { token: issueToken(user), user: publicUser(user) } };
}

async function login(body) {
  const raw = String(body.identifier ?? '').trim();
  const password = String(body.password ?? '');
  if (!raw) return bad(400, 'Nhập email hoặc số điện thoại', 'identifier');
  if (!password) return bad(400, 'Nhập mật khẩu', 'password');
  if (!isDbEnabled()) return noDb();

  const byEmail = raw.includes('@');
  const id = byEmail ? normEmail(raw) : normPhone(raw);
  const wait = lockedFor(id);
  if (wait) {
    saveEvent('auth', 'login_failed', null, { identifier: id, reason: 'locked' });
    return bad(429, `Sai quá nhiều lần. Thử lại sau ${wait} giây.`);
  }

  const res = await query(
    `SELECT id, email, phone, password_hash, created_at FROM users WHERE ${byEmail ? 'email' : 'phone'} = $1`,
    [id],
  );
  if (!res) return bad(500, 'Lỗi database, thử lại sau');
  const user = res.rows[0];
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    recordFail(id);
    saveEvent('auth', 'login_failed', null, { identifier: id, reason: user ? 'wrong_password' : 'no_account' },
      user ? Number(user.id) : null);
    return bad(401, 'Sai tài khoản hoặc mật khẩu');
  }
  fails.delete(id);
  query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
  saveEvent('auth', 'login', null, { by: byEmail ? 'email' : 'phone' }, Number(user.id));
  return { status: 200, data: { token: issueToken(user), user: publicUser(user) } };
}

async function me(auth) {
  if (!auth) return bad(401, 'Chưa đăng nhập hoặc phiên đã hết hạn');
  if (!isDbEnabled()) return noDb();
  const res = await query('SELECT id, email, phone, created_at FROM users WHERE id = $1', [auth.uid]);
  if (!res) return bad(500, 'Lỗi database, thử lại sau');
  if (!res.rows[0]) return bad(401, 'Tài khoản không còn tồn tại');
  return { status: 200, data: { user: publicUser(res.rows[0]) } };
}

/** Trả về kết quả nếu path là /api/auth/..., không thì null. */
export async function handleAuthRoute({ method, path, body, auth }) {
  if (method === 'POST' && path === '/api/auth/register') return register(body);
  if (method === 'POST' && path === '/api/auth/login') return login(body);
  if (method === 'GET' && path === '/api/auth/me') return me(auth);
  if (method === 'POST' && path === '/api/auth/logout') {
    if (auth) saveEvent('auth', 'logout', null, null, auth.uid);
    return { status: 200, data: { ok: true } };
  }
  return null;
}
