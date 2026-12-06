#pragma once

// Copy file này thành secrets.h (không commit secrets.h lên Git)
// và điền thông tin WiFi + MQTT Broker thực tế của bạn.

#define WIFI_SSID       "YOUR_WIFI_NAME"
#define WIFI_PASS       "YOUR_WIFI_PASSWORD"

// Mosquitto LAN: IP laptop (vd "192.168.1.10"), port 1883, MQTT_USE_TLS 0, không cần user/pass
// HiveMQ Cloud:  host cluster (vd "xxxx.s1.eu.hivemq.cloud"), port 8883, MQTT_USE_TLS 1,
//                user/pass tạo ở mục Access Management của cluster
#define MQTT_HOST       "192.168.1.10"
#define MQTT_PORT       1883
#define MQTT_USE_TLS    0
#define MQTT_USER       ""
#define MQTT_PASS       ""

// Tên định danh ESP32 trên dashboard: "main", "lotAB", hoặc "lotCD"
#define DEVICE_ID       "main"
