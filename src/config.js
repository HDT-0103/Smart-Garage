// Bố cục bãi đỗ: hàng ngang là chữ, cột dọc là số. Mã ô = hàng + cột (A1, B3...)
export const ROWS = ['A'];
export const COLS = [1, 2];

// Lối đi phía trước hai ô đỗ
export const LANES = [['A']];

export const SLOT_IDS = ROWS.flatMap(r => COLS.map(c => r + c));
export const LIGHT_IDS = ['A1'];

// Các ESP32 trong hệ thống. rows = những hàng ô đỗ/đèn mà thiết bị đó phụ trách.
export const DEVICES = [
  { id: 'main', name: 'ESP32 trung tâm', role: 'Nhiệt độ, độ ẩm, khí gas, báo cháy, quạt hút' },
  { id: 'lotAB', name: 'ESP32 khu A-B', role: 'Cảm biến ô đỗ và đèn hàng A, B', rows: ['A', 'B'] },
  { id: 'lotCD', name: 'ESP32 khu C-D', role: 'Cảm biến ô đỗ và đèn hàng C, D', rows: ['C', 'D'] },
];

// Ngưỡng và thông số hệ thống.
// Các giá trị đánh dấu (*) chỉnh được trong tab Cài đặt (src/settings.js ghi đè lúc chạy).
// gas (MQ-2) và air (MQ-135) là giá trị ADC thô 0..4095 của ESP32, không phải ppm.
export const T = {
  gasFanOn: 1600,      // (*) MQ-2 từ mức này: quạt tự bật
  airFanOn: 1600,      // (*) MQ-135 từ mức này: quạt tự bật
  gasFanOff: 1200,     // (*) quạt tự tắt khi MQ-2 <= mức này VÀ MQ-135 <= airFanOff
  airFanOff: 1200,     // (*)
  irFire: 2500,
  gasFire: 2800,       // (*) MQ-2 từ mức này: báo cháy
  tempFire: 55,        // (*) °C, báo cháy
  tempWarn: 40,        // (*) °C, cảnh báo
  humLow: 40,          // (*) %
  humHigh: 75,         // (*) %
  lightDistCm: 20,   // cảm biến siêu âm thấy vật trong 2..20 cm thì tính là có chuyển động
  lightHoldMs: 3000,   // (*) đèn tự động giữ sáng sau lần phát hiện cuối
  staleMs: 6000,       // thiết bị im lặng quá lâu thì coi là mất kết nối
  fieldEmpty: 48,      // µT, cảm biến từ trường khi ô trống
  fieldCar: 135,       // µT, khi có xe
  historyLen: 60,      // số điểm giữ lại cho biểu đồ
  envMs: 2000,         // chu kỳ đọc cảm biến môi trường
  motionMs: 1000,      // chu kỳ đọc cảm biến chuyển động
};

// Nguồn dữ liệu: backend thật (Node.js trong thư mục backend/) hay mô phỏng.
// Thứ tự ưu tiên:
//   1. ?backend=http://localhost:3001 trên thanh địa chỉ (được nhớ lại), ?backend=off để về mô phỏng
//   2. biến VITE_BACKEND_URL lúc build (file .env.local hoặc Environment Variables trên Vercel)
//   3. không có gì: chạy mô phỏng
function resolveBackendUrl() {
  // Bản triển khai có backend cố định không nhận URL tùy ý từ liên kết hoặc bộ nhớ cũ.
  if (import.meta.env.PROD && import.meta.env.VITE_BACKEND_URL) {
    return import.meta.env.VITE_BACKEND_URL.trim().replace(/\/+$/, '');
  }
  const KEY = 'garage-backend';
  try {
    const q = new URLSearchParams(location.search).get('backend');
    if (q === 'off' || q === '') localStorage.removeItem(KEY);
    else if (q) localStorage.setItem(KEY, q);
    if (q === 'off') return '';
    const url = q || localStorage.getItem(KEY) || import.meta.env.VITE_BACKEND_URL || '';
    return url.replace(/\/+$/, '');
  } catch {
    return import.meta.env.VITE_BACKEND_URL || '';
  }
}

export const BACKEND_URL = resolveBackendUrl();
export const LIVE = !!BACKEND_URL; // true: dữ liệu thật từ backend, false: mô phỏng
