/**
 * Ngưỡng hệ thống (giữ đồng bộ với firmware/include/config.h và src/config.js).
 * Backend chỉ dùng để ghi log cảnh báo; quyết định bật quạt / báo cháy do ESP32 tự làm.
 * gas (MQ-2) và air (MQ-135) là giá trị ADC thô 0..4095, không phải ppm.
 */
export const THRESHOLDS = {
  gasFanOn: 1600,     // MQ-2 - bật quạt
  airFanOn: 1600,     // MQ-135 - bật quạt
  gasFanOff: 1200,    // quạt tắt khi MQ-2 và MQ-135 đều <= mức này
  airFanOff: 1200,
  gasFire: 2800,      // MQ-2 - báo cháy
  tempWarn: 40,       // °C - cảnh báo nhiệt độ cao
  tempFire: 55,       // °C - báo cháy
  lightDistCm: 150,   // cm - siêu âm đo trong 2..150 cm là có chuyển động
};
