#pragma once

/**
 * TÍNH NĂNG 3a (MẠCH): CẢM BIẾN MÔI TRƯỜNG (DHT22 + MQ-2)
 * - Đọc nhiệt độ, độ ẩm, nồng độ khí gas định kỳ ENV_INTERVAL_MS.
 * - Publish JSON lên topic: garage/env
 */

void envInit();
void envLoop();

float envGetTemp();
float envGetHum();
int   envGetGas();
