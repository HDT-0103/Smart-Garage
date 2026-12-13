/**
 * TÍNH NĂNG 6: BÁO CÁO HẰNG NGÀY QUA EMAIL
 * - Lúc REPORT_TIME (giờ Việt Nam) gửi tổng kết 24 giờ qua tới email của mọi tài khoản.
 * - Web có nút "Gửi báo cáo ngay" (POST /api/notify/report).
 * Mọi lần gửi được lưu vào bảng events (feature = 'notify') để xem lại.
 */
import { REPORT_TIME, TIME_ZONE } from '../../config/env.js';
import { THRESHOLDS as T } from '../../config/thresholds.js';
import { isDbEnabled, query } from '../../storage/db.js';
import { saveEvent } from '../../storage/history.js';
import { isEmailEnabled, sendMail } from './email.js';

export function getNotifyStatus() {
  return { email: isEmailEnabled(), db: isDbEnabled(), reportTime: REPORT_TIME, timeZone: TIME_ZONE };
}

// Giờ địa phương: { date: '2026-12-13', hm: '20:05', text: '20:05 13/12/2026' }
function localNow(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}`, text: `${p.hour}:${p.minute} ${p.day}/${p.month}/${p.year}` };
}

async function allUsers() {
  const res = await query('SELECT id, email FROM users ORDER BY id');
  return res?.rows ?? [];
}

// ---------------- Báo cáo hằng ngày ----------------

const fmt = (v, d = 1) => (v == null ? '—' : Number(v).toFixed(d).replace('.', ','));
const fmtDur = ms => {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ ${m % 60} phút`;
};

/** Gom số liệu 24 giờ qua từ database. */
export async function buildStats() {
  const [env, ev, fan, cmds] = await Promise.all([
    query(`SELECT count(*)::int n, min(temp) tmin, max(temp) tmax, avg(temp) tavg, min(hum) hmin, max(hum) hmax,
                  avg(hum) havg, max(gas) gmax, avg(gas) gavg, max(air) amax, avg(air) aavg
             FROM env_readings WHERE t > now() - interval '24 hours'`),
    query(`SELECT feature, action, count(*)::int n FROM events WHERE t > now() - interval '24 hours'
            GROUP BY feature, action`),
    query(`SELECT (extract(epoch FROM t) * 1000)::bigint t, (data->>'on')::boolean on_
             FROM events WHERE feature = 'fan' AND action = 'state' AND t > now() - interval '24 hours' ORDER BY t`),
    query(`SELECT u.email, count(*)::int n FROM events e JOIN users u ON u.id = e.user_id
            WHERE e.action = 'command' AND e.t > now() - interval '24 hours' GROUP BY u.email ORDER BY n DESC`),
  ]);
  const count = (f, a) => ev?.rows.find(r => r.feature === f && r.action === a)?.n ?? 0;

  // Thời gian quạt chạy: cộng các đoạn từ lúc bật tới lúc tắt
  let fanMs = 0, onAt = null;
  for (const r of fan?.rows ?? []) {
    if (r.on_ && onAt == null) onAt = Number(r.t);
    else if (!r.on_ && onAt != null) { fanMs += Number(r.t) - onAt; onAt = null; }
  }
  if (onAt != null) fanMs += Date.now() - onAt;

  return {
    env: env?.rows?.[0] ?? { n: 0 },
    fireAlarms: count('fire', 'alarm_on'),
    carsIn: count('parking', 'car_in'),
    carsOut: count('parking', 'car_out'),
    fanOn: (fan?.rows ?? []).filter(r => r.on_).length,
    fanMs,
    offline: count('devices', 'offline'),
    commands: cmds?.rows ?? [],
  };
}

export function reportHtml(s, when) {
  const e = s.env;
  const row = (k, v, warn = false) =>
    `<tr><td style="width:58%;padding:8px 12px;color:#5b6b80;border-bottom:1px solid #e6edf5">${k}</td>
     <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e6edf5;${warn ? 'color:#dc2626' : 'color:#0b1b2e'}">${v}</td></tr>`;
  const section = (title, rows) =>
    `<h3 style="margin:22px 0 8px;font-size:15px;color:#0f766e">${title}</h3>
     <table style="width:100%;border-collapse:collapse;font-size:14px;background:#fff;border:1px solid #e6edf5;border-radius:10px">${rows}</table>`;
  return `<!doctype html><html><body style="margin:0;background:#eef3f8;font-family:Segoe UI,Arial,sans-serif">
  <div style="max-width:600px;margin:0 auto;padding:24px">
    <div style="background:linear-gradient(135deg,#0d9488,#0284c7);color:#fff;border-radius:14px;padding:20px 22px">
      <div style="font-size:13px;opacity:.85">Hầm xe thông minh · Báo cáo 24 giờ</div>
      <div style="font-size:22px;font-weight:700;margin-top:4px">${s.fireAlarms ? `⚠️ Có ${s.fireAlarms} lần báo cháy` : '✅ Hệ thống an toàn'}</div>
      <div style="font-size:13px;opacity:.85;margin-top:4px">Tính đến ${when}</div>
    </div>
    ${section('Môi trường', e.n ? [
      row('Nhiệt độ (thấp nhất / TB / cao nhất)', `${fmt(e.tmin)} / ${fmt(e.tavg)} / ${fmt(e.tmax)} °C`, e.tmax >= T.tempWarn),
      row('Độ ẩm (thấp nhất / TB / cao nhất)', `${fmt(e.hmin, 0)} / ${fmt(e.havg, 0)} / ${fmt(e.hmax, 0)} %`),
      row('MQ-2 khí gas (TB / cao nhất)', `${fmt(e.gavg, 0)} / ${fmt(e.gmax, 0)} ADC`, e.gmax >= T.gasFanOn),
      row('MQ-135 không khí (TB / cao nhất)', `${fmt(e.aavg, 0)} / ${fmt(e.amax, 0)} ADC`, e.amax >= T.airFanOn),
      row('Số lần đo đã lưu', e.n),
    ].join('') : row('Số liệu', 'Không có dữ liệu trong 24 giờ qua'))}
    ${section('An toàn và thiết bị', [
      row('Báo cháy', `${s.fireAlarms} lần`, s.fireAlarms > 0),
      row('Quạt hút', `bật ${s.fanOn} lần · chạy ${fmtDur(s.fanMs)}`),
      row('ESP32 mất kết nối', `${s.offline} lần`, s.offline > 0),
    ].join(''))}
    ${section('Bãi đỗ', [row('Lượt xe vào', s.carsIn), row('Lượt xe ra', s.carsOut)].join(''))}
    ${section('Thao tác của người dùng', s.commands.length
      ? s.commands.map(c => row(c.email, `${c.n} lệnh`)).join('')
      : row('Lệnh điều khiển', 'Không có'))}
    <p style="font-size:12px;color:#7a8ba0;margin-top:22px">Email tự động gửi lúc ${REPORT_TIME} hằng ngày tới mọi tài khoản của hệ thống. Ngưỡng: quạt bật khi MQ-2 ≥ ${T.gasFanOn} hoặc MQ-135 ≥ ${T.airFanOn}; báo cháy khi MQ-2 ≥ ${T.gasFire} hoặc nhiệt độ ≥ ${T.tempFire} °C.</p>
  </div></body></html>`;
}

const reportText = (s, when) =>
  `Báo cáo hầm xe 24 giờ (tính đến ${when})\n` +
  `Nhiệt độ: ${fmt(s.env.tmin)}–${fmt(s.env.tmax)} °C, độ ẩm ${fmt(s.env.hmin, 0)}–${fmt(s.env.hmax, 0)} %, MQ-2 cao nhất ${fmt(s.env.gmax, 0)}\n` +
  `Báo cháy: ${s.fireAlarms} lần. Quạt chạy ${fmtDur(s.fanMs)}. Xe vào ${s.carsIn}, ra ${s.carsOut}.`;

/**
 * Gửi báo cáo tới email của mọi tài khoản.
 * @param {{ userId?: number|null, manual?: boolean }} opts  manual = bấm "Gửi ngay" trên web
 */
export async function sendDailyReport({ userId = null, manual = false } = {}) {
  if (!isDbEnabled()) return { ok: false, error: 'Backend chưa nối database' };
  if (!isEmailEnabled()) return { ok: false, error: 'Backend chưa cấu hình SMTP_USER / SMTP_PASS (Gmail)' };
  const users = await allUsers();
  if (!users.length) return { ok: false, error: 'Chưa có tài khoản nào để gửi' };

  const now = localNow();
  const stats = await buildStats();
  const r = await sendMail({
    bcc: users.map(u => u.email),
    subject: `[Hầm xe] Báo cáo ngày ${now.date.split('-').reverse().join('/')}${stats.fireAlarms ? ` · ${stats.fireAlarms} lần báo cháy` : ''}`,
    html: reportHtml(stats, now.text),
    text: reportText(stats, now.text),
  });
  saveEvent('notify', manual ? 'command' : 'report_daily', null,
    { report: true, date: now.date, recipients: users.length, ok: r.ok, error: r.error ?? null }, userId);
  console.log(`[EMAIL] Báo cáo ${manual ? '(gửi ngay)' : 'hằng ngày'}: ${r.ok ? `đã gửi tới ${users.length} email` : r.error}`);
  return r.ok ? { ok: true, recipients: users.length } : r;
}

/** Mỗi 30 giây kiểm tra đã tới giờ gửi báo cáo chưa (mỗi ngày 1 lần, khởi động lại không gửi trùng). */
export function startReportScheduler() {
  let sentDate = null;
  const [rh, rm] = REPORT_TIME.split(':').map(Number);
  const target = rh * 60 + rm;

  const tick = async () => {
    const { date, hm } = localNow();
    const [h, m] = hm.split(':').map(Number);
    const mins = h * 60 + m;
    // Chỉ gửi trong 30 phút sau giờ hẹn, để backend bật muộn không gửi báo cáo bất ngờ
    if (sentDate === date || mins < target || mins > target + 30 || !isEmailEnabled() || !isDbEnabled()) return;
    sentDate = date;
    const done = await query(
      `SELECT 1 FROM events WHERE feature = 'notify' AND action = 'report_daily' AND data->>'date' = $1 AND (data->>'ok')::boolean LIMIT 1`,
      [date]);
    if (done?.rows?.length) return; // hôm nay đã gửi (trước khi backend khởi động lại)
    await sendDailyReport();
  };
  setInterval(tick, 30000);
  console.log(`[NOTIFY] Email báo cáo lúc ${REPORT_TIME}: ${isEmailEnabled() ? 'bật' : 'chưa cấu hình Gmail'}`);
}
