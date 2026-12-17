// Trang đăng nhập / đăng ký, hiện trước dashboard khi chạy với backend thật.
//   Đăng ký: email + số điện thoại + mật khẩu + nhập lại mật khẩu
//   Đăng nhập: email HOẶC số điện thoại + mật khẩu
import './AuthView.css';
import { html, $, $$ } from '../utils/dom.js';
import { login, register } from '../services/auth.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^(0|\+?84)[35789]\d{8}$/;
const cleanPhone = s => s.replace(/[\s.\-()]/g, '');

const field = (name, label, type, icon, extra = '') => `
  <label class="af" data-f="${name}">
    <span class="af-lb">${label}</span>
    <span class="af-in"><i class="ph ph-${icon}"></i>
      <input name="${name}" type="${type}" ${extra} required>
      ${type === 'password' ? '<button type="button" class="eye" aria-label="Hiện mật khẩu"><i class="ph ph-eye"></i></button>' : ''}
    </span>
    <span class="af-err" role="alert"></span>
  </label>`;

/** @param {{ onDone: () => void }} opts gọi khi đăng nhập / đăng ký thành công */
export function createAuthView({ onDone }) {
  const el = html(`
    <main class="auth">
      <section class="auth-card" aria-labelledby="auth-title">
        <div class="auth-brand">
          <div class="mark"><i class="ph-bold ph-garage"></i></div>
          <div><h1 id="auth-title">Hầm xe <em>thông minh</em></h1><p>Đăng nhập để vào bảng điều khiển</p></div>
        </div>

        <div class="auth-tabs" role="tablist">
          <button type="button" role="tab" data-mode="login" aria-selected="true">Đăng nhập</button>
          <button type="button" role="tab" data-mode="register" aria-selected="false">Đăng ký</button>
          <span class="auth-ind"></span>
        </div>

        <form class="auth-form login" novalidate>
          ${field('identifier', 'Email hoặc số điện thoại', 'text', 'user', 'autocomplete="username" placeholder="ban@email.com hoặc 0912345678"')}
          ${field('password', 'Mật khẩu', 'password', 'lock-key', 'autocomplete="current-password"')}
          <p class="auth-msg" role="alert"></p>
          <button class="btn primary lg auth-submit" type="submit"><i class="ph-bold ph-sign-in"></i>Đăng nhập</button>
        </form>

        <form class="auth-form register" novalidate hidden>
          ${field('email', 'Email', 'email', 'envelope-simple', 'autocomplete="email" placeholder="ban@email.com"')}
          ${field('phone', 'Số điện thoại', 'tel', 'phone', 'autocomplete="tel" inputmode="tel" placeholder="0912345678"')}
          ${field('password', 'Mật khẩu', 'password', 'lock-key', 'autocomplete="new-password" placeholder="Ít nhất 8 ký tự"')}
          ${field('confirmPassword', 'Nhập lại mật khẩu', 'password', 'lock-key', 'autocomplete="new-password"')}
          <p class="auth-msg" role="alert"></p>
          <button class="btn primary lg auth-submit" type="submit"><i class="ph-bold ph-user-plus"></i>Tạo tài khoản</button>
        </form>
      </section>
    </main>`);

  if (import.meta.env.PROD && import.meta.env.VITE_BACKEND_URL) {
    $('.auth-tabs', el).style.display = 'none';
  }
  const forms = { login: $('.auth-form.login', el), register: $('.auth-form.register', el) };

  // Chuyển giữa Đăng nhập / Đăng ký
  function setMode(mode) {
    el.dataset.mode = mode;
    for (const b of $$('.auth-tabs [data-mode]', el)) b.setAttribute('aria-selected', String(b.dataset.mode === mode));
    for (const [m, f] of Object.entries(forms)) f.hidden = m !== mode;
    $('input', forms[mode]).focus();
  }
  for (const b of $$('.auth-tabs [data-mode]', el)) b.addEventListener('click', () => setMode(b.dataset.mode));

  // Nút hiện / ẩn mật khẩu
  for (const eye of $$('.eye', el)) {
    eye.addEventListener('click', () => {
      const input = eye.previousElementSibling;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      eye.innerHTML = `<i class="ph ph-${show ? 'eye-slash' : 'eye'}"></i>`;
      eye.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
    });
  }

  function setErr(form, name, msg) {
    const f = $(`[data-f="${name}"]`, form);
    if (!f) return;
    $('.af-err', f).textContent = msg || '';
    $('input', f).toggleAttribute('aria-invalid', !!msg);
    f.classList.toggle('bad', !!msg);
  }
  function clearErrs(form) {
    for (const f of $$('[data-f]', form)) setErr(form, f.dataset.f, '');
    $('.auth-msg', form).textContent = '';
  }
  // Gõ lại thì xoá lỗi của ô đó
  el.addEventListener('input', e => {
    const f = e.target.closest('[data-f]');
    if (f) setErr(f.closest('form'), f.dataset.f, '');
  });

  // Kiểm tra trên trình duyệt trước (backend kiểm tra lại lần nữa)
  function validate(mode, v) {
    const errs = {};
    if (mode === 'login') {
      if (!v.identifier) errs.identifier = 'Nhập email hoặc số điện thoại';
      else if (v.identifier.includes('@') ? !EMAIL_RE.test(v.identifier) : !PHONE_RE.test(cleanPhone(v.identifier))) {
        errs.identifier = 'Email hoặc số điện thoại không đúng định dạng';
      }
      if (!v.password) errs.password = 'Nhập mật khẩu';
    } else {
      if (!EMAIL_RE.test(v.email)) errs.email = 'Email không hợp lệ';
      if (!PHONE_RE.test(cleanPhone(v.phone))) errs.phone = 'Số điện thoại 10 số, ví dụ 0912345678';
      if (v.password.length < 8) errs.password = 'Mật khẩu cần ít nhất 8 ký tự';
      if (!v.confirmPassword) errs.confirmPassword = 'Nhập lại mật khẩu';
      else if (v.password !== v.confirmPassword) errs.confirmPassword = 'Mật khẩu nhập lại không khớp';
    }
    return errs;
  }

  for (const [mode, form] of Object.entries(forms)) {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      clearErrs(form);
      const v = Object.fromEntries([...new FormData(form)].map(([k, x]) => [k, k.toLowerCase().includes('password') ? String(x) : String(x).trim()]));
      const errs = validate(mode, v);
      if (Object.keys(errs).length) {
        for (const [k, m] of Object.entries(errs)) setErr(form, k, m);
        $(`[name="${Object.keys(errs)[0]}"]`, form).focus();
        return;
      }

      const btn = $('.auth-submit', form);
      btn.disabled = true;
      form.classList.add('busy');
      const res = mode === 'login' ? await login(v.identifier, v.password) : await register(v);
      btn.disabled = false;
      form.classList.remove('busy');

      if (res.ok) { onDone(); return; }
      const { error, field: f } = res.data;
      if (f && $(`[data-f="${f}"]`, form)) { setErr(form, f, error); $(`[name="${f}"]`, form).focus(); }
      else $('.auth-msg', form).textContent = error || 'Có lỗi xảy ra, thử lại sau';
    });
  }

  requestAnimationFrame(() => setMode('login'));
  return { el };
}
