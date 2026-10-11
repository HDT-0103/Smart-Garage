// Bố cục bãi đỗ: hàng ngang là chữ, cột dọc là số. Mã ô = hàng + cột (A1, B3...)
export const ROWS = ['A', 'B', 'C', 'D'];
export const COLS = [1, 2, 3, 4, 5];

// Lối đi nằm giữa từng cặp hàng, xe vào từ cột 1
export const LANES = [['A', 'B'], ['C', 'D']];

export const SLOT_IDS = ROWS.flatMap(r => COLS.map(c => r + c));

// Các ESP32 trong hệ thống. rows = những hàng ô đỗ/đèn mà thiết bị đó phụ trách.
export const DEVICES = [
  { id: 'main', name: 'ESP32 trung tâm', role: 'Nhiệt độ, độ ẩm, khí gas, báo cháy, quạt hút' },
  { id: 'lotAB', name: 'ESP32 khu A-B', role: 'Cảm biến ô đỗ và đèn hàng A, B', rows: ['A', 'B'] },
  { id: 'lotCD', name: 'ESP32 khu C-D', role: 'Cảm biến ô đỗ và đèn hàng C, D', rows: ['C', 'D'] },
];

// Ngưỡng và thông số hệ thống.
// Các giá trị đánh dấu (*) chỉnh được trong tab Cài đặt (src/settings.js ghi đè lúc chạy).
export const T = {
  gasFanOn: 400,       // (*) ppm, quạt tự bật
  gasFanOff: 250,      // (*) ppm, quạt tự tắt
  gasFire: 800,        // (*) ppm, báo cháy
  tempFire: 55,        // (*) °C, báo cháy
  tempWarn: 40,        // (*) °C, cảnh báo
  humLow: 40,          // (*) %
  humHigh: 75,         // (*) %
  lightDistCm: 150,    // cảm biến siêu âm thấy vật gần hơn mức này thì tính là có chuyển động
  lightHoldMs: 8000,   // (*) đèn tự động giữ sáng sau lần phát hiện cuối
  staleMs: 6000,       // thiết bị im lặng quá lâu thì coi là mất kết nối
  fieldEmpty: 48,      // µT, cảm biến từ trường khi ô trống
  fieldCar: 135,       // µT, khi có xe
  historyLen: 60,      // số điểm giữ lại cho biểu đồ
  envMs: 2000,         // chu kỳ đọc cảm biến môi trường
  motionMs: 1000,      // chu kỳ đọc cảm biến chuyển động
};
