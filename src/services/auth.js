// Đăng nhập / đăng ký qua backend (backend/src/api/auth.js), chỉ dùng khi LIVE = true.
// Token lưu trong localStorage, gửi kèm header Authorization cho các lệnh điều khiển và chatbot.
import { BACKEND_URL } from '../config.js';

const KEY = 'garage-auth';
let session = load(); // { token, user } | null

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
function save(s) {
  session = s;
  try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch {}
}

export const currentUser = () => session?.user ?? null;
export const authHeaders = () => (session?.token ? { Authorization: `Bearer ${session.token}` } : {});

/** Gọi API backend, trả về { ok, status, data }. Không ném lỗi. */
export async function api(path, { method = 'GET', body } = {}) {
  try {
    const res = await fetch(`${BACKEND_URL}${path}`, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...authHeaders() },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && session && !path.startsWith('/api/auth/login')) expired();
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: `Không kết nối được backend ${BACKEND_URL}` } };
  }
}

async function finish(res) {
  if (res.ok) save({ token: res.data.token, user: res.data.user });
  return res;
}

export const login = (identifier, password) =>
  api('/api/auth/login', { method: 'POST', body: { identifier, password } }).then(finish);

export const register = form =>
  api('/api/auth/register', { method: 'POST', body: form }).then(finish);

/** Kiểm tra token đã lưu còn hợp lệ không. true: đã đăng nhập. */
export async function checkSession() {
  if (!session?.token) return false;
  const res = await api('/api/auth/me');
  if (res.ok) { save({ ...session, user: res.data.user }); return true; }
  if (res.status === 0) return true; // backend tạm mất kết nối: vẫn vào dashboard, lệnh sẽ báo lỗi riêng
  save(null);
  return false;
}

export async function logout() {
  await api('/api/auth/logout', { method: 'POST' }); // để backend ghi lại lần đăng xuất
  save(null);
  location.reload();
}

// Phiên hết hạn giữa chừng: quay về trang đăng nhập
function expired() {
  save(null);
  location.reload();
}
