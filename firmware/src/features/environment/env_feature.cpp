#include "env_feature.h"
#include <Arduino.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <WiFi.h>
#include "config.h"
#include "topics.h"
#include "../../core/mqtt_client.h"

static DHT dht(PIN_DHT, DHT_TYPE);
static unsigned long lastGasRead = 0;
static unsigned long lastEnvRead = 0;

static float latestTemp = NAN;
static float latestHum  = NAN;
static int   latestGas  = 0;
static int   latestAir  = 0;

void envInit() {
  pinMode(PIN_MQ2, INPUT);
  pinMode(PIN_MQ135, INPUT);
  analogReadResolution(12); // ADC 12 bit: 0..4095
  dht.begin();
}

void envLoop() {
  unsigned long now = millis();

  // MQ-2, MQ-135: giá trị ADC thô, không quy đổi ra ppm (chưa hiệu chuẩn)
  if (now - lastGasRead >= GAS_INTERVAL_MS) {
    lastGasRead = now;
    latestGas = analogRead(PIN_MQ2);
    latestAir = analogRead(PIN_MQ135);
  }

  if (now - lastEnvRead < ENV_INTERVAL_MS) return;
  lastEnvRead = now;

  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("[ENV] Lỗi đọc DHT11, giữ giá trị cũ");
  } else {
    latestTemp = t;
    latestHum  = h;
  }

  // Chưa có nhiệt độ hợp lệ lần nào thì chưa gửi (báo cháy theo gas vẫn chạy bình thường)
  if (isnan(latestTemp)) return;

  JsonDocument doc;
  doc["temp"] = round(latestTemp * 10.0f) / 10.0f;
  doc["hum"]  = round(latestHum * 10.0f) / 10.0f;
  doc["gas"]  = latestGas;
  doc["air"]  = latestAir;
  doc["rssi"] = WiFi.RSSI();
  mqttPublishJson(TOPIC_ENV, doc);
}

float envGetTemp() { return latestTemp; }
float envGetHum()  { return latestHum; }
int   envGetGas()  { return latestGas; }
int   envGetAir()  { return latestAir; }
