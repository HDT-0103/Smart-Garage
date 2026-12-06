/**
 * Ngưỡng hệ thống (giữ đồng bộ với firmware/include/config.h và src/config.js).
 * Backend chỉ dùng để ghi log cảnh báo; quyết định bật quạt / báo cháy do ESP32 tự làm.
 */
export const THRESHOLDS = {
  gasFanOn: 400,      // ppm - bật quạt hút
  gasFanOff: 250,     // ppm - tắt quạt hút
  gasFire: 800,       // ppm - báo cháy
  tempWarn: 40,       // °C - cảnh báo nhiệt độ cao
  tempFire: 55,       // °C - báo cháy
  lightDistCm: 150,   // cm - siêu âm đo gần hơn mức này là có chuyển động
};
