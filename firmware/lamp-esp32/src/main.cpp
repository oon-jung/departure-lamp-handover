#include <Arduino.h>
#include "comm/SerialProtocol.h"
#include "config/ConfigStore.h"

static LampConfig cfg;

// 20 ms tick on a fixed grid: lastTickMs advances by kTickMs (never jumps to millis()), so loop
// lateness does not accumulate. After a stall, at most kMaxCatchUpTicks ticks run back to back;
// a longer backlog is dropped and the grid re-phased to the current time.
static constexpr uint32_t kTickMs = 20;
static constexpr uint8_t kMaxCatchUpTicks = 5;
static uint32_t lastTickMs = 0;

// Plan 4 (firmware) fills this with: sensors -> state machine -> motion player.
static void onTick(uint32_t nowMs) {
  (void)nowMs;
}

void setup() {
  cfg = defaultLampConfig();
  bool loaded = loadLampConfigFromNvs(cfg);
  serialProtocolBegin(loaded);
  if (!loaded) logEvent("warn", "nvs_load_failed_using_defaults");  // design §8
  lastTickMs = millis();
}

void loop() {
  serialProtocolPoll(cfg);
  uint32_t now = millis();
  uint8_t ran = 0;
  while (now - lastTickMs >= kTickMs && ran < kMaxCatchUpTicks) {
    lastTickMs += kTickMs;
    onTick(lastTickMs);
    ran++;
  }
  if (now - lastTickMs >= kTickMs) lastTickMs = now - (now - lastTickMs) % kTickMs;
}
