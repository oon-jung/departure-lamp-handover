#include <Arduino.h>
#include "comm/SerialProtocol.h"
#include "config/ConfigStore.h"

static LampConfig cfg;
static uint32_t lastTickMs = 0;

// Plan 4 (firmware) fills this with: sensors -> state machine -> motion player.
static void onTick(uint32_t nowMs) {
  (void)nowMs;
}

void setup() {
  cfg = defaultLampConfig();
  bool loaded = loadLampConfigFromNvs(cfg);
  serialProtocolBegin(loaded);
}

void loop() {
  serialProtocolPoll(cfg);
  uint32_t now = millis();
  if (now - lastTickMs >= 20) {
    lastTickMs = now;
    onTick(now);
  }
}
