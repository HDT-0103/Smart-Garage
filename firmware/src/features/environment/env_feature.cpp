#include "env_feature.h"
#include <Arduino.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include "config.h"
#include "topics.h"
#include "../../core/mqtt_client.h"

static DHT dht(PIN_DHT, DHT22);
static unsigned long lastEnvRead = 0;

static float latestTemp = 0.0f;
static float latestHum  = 0.0f;
static int   latestGas  = 0;

static int readGasPpm() {
  int rawAdc = analogRead(PIN_MQ2); // ESP32 ADC 12-bit: 0..4095
  // TODO: Hiệu chỉnh MQ-2 theo đường cong ppm thực tế (Ro trong không khí sạch)
  return map(rawAdc, 0, 4095, 0, 1000);
}

void envInit() {
  pinMode(PIN_MQ2, INPUT);
  dht.begin();
}

void envLoop() {
  unsigned long now = millis();
  if (now - lastEnvRead < ENV_INTERVAL_MS) return;
  lastEnvRead = now;

  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("[ENV] Lỗi đọc cảm biến DHT22!");
    return;
  }

  latestTemp = t;
  latestHum  = h;
  latestGas  = readGasPpm();

  JsonDocument doc;
  doc["temp"] = round(latestTemp * 10.0f) / 10.0f;
  doc["hum"]  = round(latestHum * 10.0f) / 10.0f;
  doc["gas"]  = latestGas;
  mqttPublishJson(TOPIC_ENV, doc);
}

float envGetTemp() { return latestTemp; }
float envGetHum()  { return latestHum; }
int   envGetGas()  { return latestGas; }
