#include "wifi_manager.h"
#include <WiFi.h>
#include "secrets.h"

static unsigned long lastReconnectAttempt = 0;

void wifiInit() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("[WiFi] Đang kết nối ");
  Serial.println(WIFI_SSID);
}

void wifiLoop() {
  if (WiFi.status() == WL_CONNECTED) return;
  unsigned long now = millis();
  if (now - lastReconnectAttempt > 5000) {
    lastReconnectAttempt = now;
    Serial.println("[WiFi] Thử kết nối lại...");
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASS);
  }
}

bool wifiIsConnected() {
  return WiFi.status() == WL_CONNECTED;
}
