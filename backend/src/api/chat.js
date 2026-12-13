/**
 * Chatbot trợ lý hầm xe (Google Gemini).
 *
 *   POST /api/chat  { messages: [{ role: 'user'|'model', text }] }  (cần đăng nhập)
 *
 * API key chỉ nằm ở backend (GEMINI_API_KEY), trình duyệt không bao giờ thấy.
 * Mỗi câu hỏi gửi kèm trạng thái hầm xe lúc đó để bot trả lời đúng số liệu thật.
 * Chatbot chỉ trả lời, không gửi lệnh điều khiển thiết bị.
 */
import { GEMINI_API_KEY, GEMINI_MODEL } from '../config/env.js';
import { THRESHOLDS as T } from '../config/thresholds.js';
import { getSnapshot } from './snapshot.js';

const MAX_TURNS = 12;      // chỉ gửi 12 lượt gần nhất
const MAX_TEXT = 1000;     // ký tự mỗi tin
const TIMEOUT_MS = 30000;

const ago = t => (t ? `${Math.round((Date.now() - new Date(t).getTime()) / 1000)} giây trước` : 'chưa nhận dữ liệu');

/** Tóm tắt trạng thái hiện tại thành văn bản ngắn cho mô hình đọc. */
function describeGarage() {
  const s = getSnapshot();
  const env = s.env.at(-1);
  const slots = Object.values(s.slots);
  const free = slots.filter(x => x.updatedAt != null && !x.occupied).length;
  const lines = [
    `Thời điểm: ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`,
    `MQTT broker: ${s.broker.connected ? 'đã kết nối' : 'MẤT KẾT NỐI'}`,
    `ESP32: ${Object.values(s.devices).map(d => `${d.id} ${d.online ? 'online' : 'offline'}${d.rssi != null ? ` (RSSI ${d.rssi} dBm)` : ''}`).join(', ') || 'chưa có'}`,
    env
      ? `Môi trường (${ago(env.t)}): nhiệt độ ${env.temp} °C, độ ẩm ${env.hum} %, MQ-2 gas ${env.gas} ADC, MQ-135 không khí ${env.air ?? 'n/a'} ADC`
      : 'Môi trường: chưa nhận dữ liệu',
    `Báo cháy: ${s.fire.alarm ? `ĐANG BÁO CHÁY (nguyên nhân: ${s.fire.cause ?? 'không rõ'})` : 'an toàn'}${s.fire.suppressed ? ', đã tắt từ web nhưng chỉ số còn cao' : ''}; còi ${s.fire.sirenEnabled ? 'bật' : 'tắt'}`,
    `Quạt hút: ${s.fan.on ? 'đang chạy' : 'tắt'}, chế độ ${s.fan.mode === 'auto' ? 'tự động' : 'thủ công'}`,
    `Bãi đỗ: ${slots.length} chỗ, còn trống ${free}. ${slots.map(x => `${x.id}: ${x.updatedAt == null ? 'chưa có dữ liệu' : x.occupied ? 'có xe' : 'trống'}`).join('; ')}`,
    `Đèn: ${Object.values(s.lights).map(l => `${l.id} ${l.on ? 'sáng' : 'tắt'} (${l.mode === 'auto' ? 'tự động' : 'thủ công'}${l.distance != null ? `, siêu âm ${l.distance} cm` : ''})`).join('; ')}`,
  ];
  return lines.join('\n');
}

const SYSTEM = `Bạn là trợ lý ảo của hệ thống "Hầm xe thông minh" (Smart Garage), trả lời bằng tiếng Việt, ngắn gọn, thân thiện.
Hệ thống gồm: ESP32 đọc DHT11 (nhiệt độ, độ ẩm), MQ-2 (khí gas/khói), MQ-135 (chất lượng không khí), cảm biến lửa IR,
2 cảm biến Hall cho 2 chỗ đỗ A1, A2, cảm biến siêu âm HC-SR04 bật đèn khi có vật trong 2-${T.lightDistCm} cm,
quạt hút qua relay, còi báo cháy. Dữ liệu đi ESP32 -> MQTT -> backend Node.js -> web dashboard; lịch sử lưu trên Supabase.
Giá trị MQ-2/MQ-135 là ADC thô 0..4095 (không phải ppm).
Ngưỡng: quạt tự bật khi MQ-2 >= ${T.gasFanOn} hoặc MQ-135 >= ${T.airFanOn}; tự tắt khi cả hai <= ${T.gasFanOff}/${T.airFanOff};
báo cháy khi MQ-2 >= ${T.gasFire}, nhiệt độ >= ${T.tempFire} °C hoặc cảm biến lửa phát hiện; cảnh báo nhiệt khi >= ${T.tempWarn} °C.
Chỉ dùng số liệu trong phần "Trạng thái hiện tại" bên dưới, không bịa số. Nếu thiếu dữ liệu thì nói rõ.
Bạn KHÔNG điều khiển được thiết bị; nếu người dùng muốn bật/tắt gì thì hướng dẫn họ dùng tab tương ứng trên dashboard
(Chiếu sáng, An toàn, Cài đặt). Khi có báo cháy, nhắc an toàn trước tiên.
Câu hỏi không liên quan đến hầm xe thì trả lời ngắn và lịch sự kéo về chủ đề.`;

function cleanHistory(messages) {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter(m => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string' && m.text.trim())
    .slice(-MAX_TURNS)
    .map(m => ({ role: m.role, parts: [{ text: m.text.trim().slice(0, MAX_TEXT) }] }));
}

export async function handleChat(body) {
  if (!GEMINI_API_KEY) return { status: 503, data: { error: 'Backend chưa cấu hình GEMINI_API_KEY' } };
  const contents = cleanHistory(body?.messages);
  if (!contents.length || contents.at(-1).role !== 'user') {
    return { status: 400, data: { error: 'Thiếu câu hỏi' } };
  }

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: `${SYSTEM}\n\nTrạng thái hiện tại:\n${describeGarage()}` }] },
          contents,
          generationConfig: { temperature: 0.4, maxOutputTokens: 800 },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('[CHAT] Gemini lỗi', res.status, data?.error?.message);
      const msg = res.status === 429 ? 'Chatbot đang quá tải hoặc hết lượt miễn phí, thử lại sau ít phút'
        : 'Chatbot tạm thời không trả lời được';
      return { status: 502, data: { error: msg } };
    }
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .filter(p => typeof p.text === 'string' && !p.thought)
      .map(p => p.text).join('').trim();
    return { status: 200, data: { text: text || 'Xin lỗi, mình chưa có câu trả lời cho câu này.' } };
  } catch (err) {
    console.error('[CHAT] Không gọi được Gemini:', err.message);
    return { status: 504, data: { error: 'Chatbot phản hồi quá lâu, thử lại sau' } };
  }
}
