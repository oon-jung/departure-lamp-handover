#pragma once
// Mirrors packages/lamp-schema LampConfig (schemaVersion 1). Field names follow the JSON.
#include <stdint.h>

struct ItemSlot {
  char id[12];
  char label[40];  // schema max 12 chars × 3 UTF-8 bytes + NUL
  char oledLabel[11];
  bool enabled;
  uint8_t switchIndex;
};

struct LedSpec {
  uint8_t brightness;
  enum class Pattern : uint8_t { Steady, Pulse, Blink } pattern;
};

struct BehaviorSpec {
  enum class Motion : uint8_t { Pointing, Nodding, Shaking, None } motion;
  enum class Intensity : uint8_t { Low, Medium, High } intensity;
  uint8_t repeat;
  uint16_t durationMs;
  LedSpec led;
  bool showReasonOnOled;
};

struct LampConfig {
  uint8_t schemaVersion;
  char name[64];  // schema max 20 chars × 3 UTF-8 bytes + NUL
  uint8_t itemCount;
  ItemSlot items[3];
  BehaviorSpec missingItem, allReady, doorWarning;
  uint16_t checkDelayMs;
  uint32_t repeatIntervalMs;
  uint32_t presenceTimeoutMs;
  uint32_t pirCooldownMs;
  uint8_t idleLedBrightness;
  uint8_t panRest, panUser, panSlots[3], tiltRest, tiltDown;
};

LampConfig defaultLampConfig();
