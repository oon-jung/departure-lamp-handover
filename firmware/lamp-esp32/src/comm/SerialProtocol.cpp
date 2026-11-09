#include "SerialProtocol.h"
#include <Arduino.h>
#include <ArduinoJson.h>
#include <string.h>
#include "config/ConfigStore.h"

void logEvent(const char* level, const char* msg) {
  JsonDocument e;
  e["evt"] = "log";
  e["level"] = level;
  e["msg"] = msg;
  serializeJson(e, Serial);
  Serial.println();
}

namespace {
constexpr size_t kLineMax = 4096;
char lineBuf[kLineMax];
size_t lineLen = 0;
bool discarding = false;

void replyError(const char* cmd, const char* msg) {
  JsonDocument r;
  r["ok"] = false;
  if (cmd) r["cmd"] = cmd;
  r["error"] = msg;
  serializeJson(r, Serial);
  Serial.println();
}

void handleLine(char* line, LampConfig& cfg) {
  while (*line == ' ' || *line == '\t' || *line == '\r') line++;  // tolerate indented NDJSON
  if (line[0] != '{') return;  // ignore boot ROM noise / non-JSON lines
  JsonDocument doc;
  if (deserializeJson(doc, line)) {
    replyError(nullptr, "invalid JSON");
    return;
  }
  const char* cmd = doc["cmd"] | "";
  if (!strcmp(cmd, "ping")) {
    Serial.println("{\"ok\":true,\"cmd\":\"ping\",\"fw\":\"" LAMP_FW_VERSION "\",\"schemaVersion\":1}");
  } else if (!strcmp(cmd, "setConfig")) {
    const char* err = nullptr;
    if (parseLampConfigVariant(doc["config"], cfg, &err)) {
      // RAM commit already happened; a flaky flash must not block the demo, but say so.
      bool persisted = false;
#ifdef ARDUINO_ARCH_ESP32
      persisted = saveLampConfigToNvs(cfg);
#endif
      if (persisted) {
        Serial.println("{\"ok\":true,\"cmd\":\"setConfig\",\"persisted\":true}");
      } else {
        Serial.println("{\"ok\":true,\"cmd\":\"setConfig\",\"persisted\":false,\"warning\":\"nvs_save_failed\"}");
        logEvent("warn", "nvs_save_failed");
      }
    } else {
      replyError("setConfig", err);
    }
  } else if (!strcmp(cmd, "getConfig")) {
    Serial.print("{\"ok\":true,\"cmd\":\"getConfig\",\"config\":");
    serializeLampConfig(cfg, Serial);
    Serial.println("}");
  } else {
    replyError(nullptr, "unknown cmd");
  }
}
}  // namespace

void serialProtocolBegin(bool configLoaded) {
#ifdef ARDUINO_ARCH_ESP32
  Serial.setRxBufferSize(4096);  // must precede begin()
#endif
  Serial.begin(115200);
  Serial.print("{\"evt\":\"boot\",\"fw\":\"" LAMP_FW_VERSION "\",\"configLoaded\":");
  Serial.print(configLoaded ? "true" : "false");
  Serial.println("}");
}

void serialProtocolPoll(LampConfig& cfg) {
  while (Serial.available() > 0) {
    char ch = (char)Serial.read();
    if (ch == '\r') continue;
    if (ch == '\n') {
      if (!discarding && lineLen > 0) {
        lineBuf[lineLen] = 0;
        handleLine(lineBuf, cfg);
      }
      lineLen = 0;
      discarding = false;
      continue;
    }
    if (discarding) continue;
    if (lineLen >= kLineMax - 1) {
      discarding = true;
      lineLen = 0;
      logEvent("warn", "line too long");
      continue;
    }
    lineBuf[lineLen++] = ch;
  }
}
