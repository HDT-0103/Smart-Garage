/**
 * Bố cục bãi đỗ và danh sách ESP32 (giữ đồng bộ với src/config.js bên Web).
 * Mã ô = hàng + cột: A1, B3, ...
 */
export const ROWS = ['A'];
export const COLS = [1, 2];
export const SLOT_IDS = ROWS.flatMap(r => COLS.map(c => r + c));
export const LIGHT_IDS = ['A1'];

// main: môi trường + báo cháy + quạt; lotAB / lotCD: ô đỗ + đèn từng khu
export const DEVICE_IDS = ['main', 'lotAB', 'lotCD'];
