#include "mqtt_client.h"
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include "secrets.h"
#include "topics.h"
#include "wifi_manager.h"

// MQTT_USE_TLS = 1: kết nối mã hoá (HiveMQ Cloud, cổng 8883); 0: Mosquitto trong LAN (cổng 1883)
#ifndef MQTT_USE_TLS
  #define MQTT_USE_TLS 0
#endif

#if MQTT_USE_TLS
static WiFiClientSecure netClient;
#else
static WiFiClient netClient;
#endif
static PubSubClient mqtt(netClient);
static CommandHandler userHandler = nullptr;
static ConnectHandler connectHandler = nullptr;
static unsigned long lastMqttAttempt = 0;

static void onRawMessage(char* topic, byte* payload, unsigned int len) {
  if (!userHandler) return;
  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, payload, len);
  if (err) {
    Serial.print("[MQTT] Lỗi parse JSON: ");
    Serial.println(err.c_str());
    return;
  }
  userHandler(String(topic), doc);
}

void mqttInit(CommandHandler handler, ConnectHandler onConnect) {
  userHandler = handler;
  connectHandler = onConnect;
#if MQTT_USE_TLS
  // Mã hoá đường truyền nhưng không kiểm tra chứng chỉ server, đủ cho đồ án.
  // Muốn kiểm tra: thay bằng netClient.setCACert(<chứng chỉ gốc ISRG Root X1>).
  netClient.setInsecure();
#endif
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onRawMessage);
}

void mqttLoop() {
  if (!wifiIsConnected()) return;

  if (!mqtt.connected()) {
    unsigned long now = millis();
    if (now - lastMqttAttempt < 3000) return;
    lastMqttAttempt = now;

    String statusTopic = topicDeviceStatus(DEVICE_ID);
    String clientId = String("smart-garage-") + DEVICE_ID;

    // Last Will (LWT): mất điện / rớt mạng -> broker tự publish "offline"
    bool connected = strlen(MQTT_USER) > 0
      ? mqtt.connect(clientId.c_str(), MQTT_USER, MQTT_PASS, statusTopic.c_str(), 1, true, "offline")
      : mqtt.connect(clientId.c_str(), statusTopic.c_str(), 1, true, "offline");

    if (connected) {
      Serial.println("[MQTT] Kết nối thành công!");
      mqtt.publish(statusTopic.c_str(), "online", true);
      mqtt.subscribe(TOPIC_CMD_ALL);
      if (connectHandler) connectHandler();
    } else {
      Serial.print("[MQTT] Kết nối thất bại, rc=");
      Serial.println(mqtt.state());
    }
    return;
  }

  mqtt.loop();
}

bool mqttIsConnected() {
  return mqtt.connected();
}

bool mqttPublishJson(const char* topic, JsonDocument& doc, bool retain) {
  if (!mqtt.connected()) return false;
  char buf[256];
  serializeJson(doc, buf, sizeof(buf));
  return mqtt.publish(topic, buf, retain);
}
