#pragma once
#include <ArduinoJson.h>

using CommandHandler = void (*)(const String& topic, JsonDocument& doc);

void mqttInit(CommandHandler handler);
void mqttLoop();
bool mqttIsConnected();
bool mqttPublishJson(const char* topic, JsonDocument& doc, bool retain = false);
