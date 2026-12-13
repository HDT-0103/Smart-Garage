#pragma once

/**
 * TÍNH NĂNG 3a (MẠCH): CẢM BIẾN MÔI TRƯỜNG (DHT11 + MQ-2 + MQ-135)
 * - MQ-2 (khí gas) và MQ-135 (chất lượng không khí): đọc ADC thô 0..4095 mỗi GAS_INTERVAL_MS.
 * - DHT11: đọc nhiệt độ, độ ẩm mỗi ENV_INTERVAL_MS.
 * - Publish JSON lên topic garage/env: { "temp": 30.4, "hum": 66, "gas": 850, "air": 920, "ir": 0 }
 */

void envInit();
void envLoop();
void envPublishReading();

float envGetTemp();     // NAN khi DHT11 chưa đọc được lần nào
float envGetHum();
int   envGetGas();      // ADC MQ-2
int   envGetAir();      // ADC MQ-135
int   envGetIr();       // Mức IR: 4095 - ADC thô
