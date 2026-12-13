/**
 * Gửi email qua SMTP (mặc định Gmail, cổng 465 SSL) bằng nodemailer.
 */
import nodemailer from 'nodemailer';
import { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } from '../../config/env.js';

export const isEmailEnabled = () => !!(SMTP_USER && SMTP_PASS);

let transport = null;
const getTransport = () => (transport ??= nodemailer.createTransport({
  host: SMTP_HOST,
  port: SMTP_PORT,
  secure: SMTP_PORT === 465,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
}));

/**
 * Gửi một email. Nhiều người nhận thì đặt ở BCC để không lộ email của nhau.
 * @returns {Promise<{ ok: boolean, error?: string }>}
 */
export async function sendMail({ bcc, subject, html, text }) {
  if (!isEmailEnabled()) return { ok: false, error: 'Backend chưa cấu hình SMTP_USER / SMTP_PASS' };
  try {
    await getTransport().sendMail({
      from: `"Hầm xe thông minh" <${SMTP_USER}>`,
      to: SMTP_USER,
      bcc,
      subject,
      html,
      text,
    });
    return { ok: true };
  } catch (err) {
    console.error('[EMAIL] Gửi thất bại:', err.message);
    const error = /Invalid login|BadCredentials|535/.test(err.message)
      ? 'Gmail từ chối đăng nhập: kiểm tra SMTP_USER và mật khẩu ứng dụng 16 ký tự'
      : `Không gửi được email: ${err.message}`;
    return { ok: false, error };
  }
}
