#pragma once
#include <ArduinoJson.h>

using CommandHandler = void (*)(const String& topic, JsonDocument& doc);
using ConnectHandler = void (*)();

void mqttInit(CommandHandler handler, ConnectHandler onConnect = nullptr);
void mqttLoop();
bool mqttIsConnected();
bool mqttPublishJson(const char* topic, JsonDocument& doc, bool retain = false);
