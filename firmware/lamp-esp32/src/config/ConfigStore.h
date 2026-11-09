#pragma once
#include <ArduinoJson.h>
#include "LampConfig.h"

#ifdef NATIVE_TEST
#include <string>
#else
#include <Print.h>
#endif

// Validates and parses. On failure returns false, sets *error to a static string
// naming the offending field, and leaves `out` untouched.
bool parseLampConfig(const char* json, LampConfig& out, const char** error);
bool parseLampConfigVariant(JsonVariantConst root, LampConfig& out, const char** error);

// Fills `doc` with the config JSON object.
void lampConfigToJson(const LampConfig& cfg, JsonDocument& doc);

#ifdef NATIVE_TEST
void serializeLampConfigToString(const LampConfig& cfg, std::string& out);
#else
void serializeLampConfig(const LampConfig& cfg, Print& out);
#endif

#ifdef ARDUINO_ARCH_ESP32
bool loadLampConfigFromNvs(LampConfig& out);
bool saveLampConfigToNvs(const LampConfig& cfg);
#endif
