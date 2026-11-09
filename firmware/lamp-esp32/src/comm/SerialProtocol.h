#pragma once
#include "config/LampConfig.h"

#define LAMP_FW_VERSION "0.1.0"

// Serial.setRxBufferSize(4096) BEFORE Serial.begin(115200); prints the boot event.
void serialProtocolBegin(bool configLoaded);
// Reads full newline-terminated lines; handles ping / setConfig / getConfig.
void serialProtocolPoll(LampConfig& cfg);
// Emits {"evt":"log","level":...,"msg":...} (design §4.2). Call after serialProtocolBegin().
void logEvent(const char* level, const char* msg);
