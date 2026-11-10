#include "ConfigStore.h"
#include <string.h>

LampConfig defaultLampConfig() {
  LampConfig c;
  memset(&c, 0, sizeof(c));
  c.schemaVersion = 1;
  strcpy(c.name, "\xEA\xB8\xB0\xEB\xB3\xB8 \xEC\x84\xA4\xEC\xA0\x95");  // "기본 설정"
  c.itemCount = 3;
  auto item = [&](int i, const char* id, const char* label, const char* oled) {
    strcpy(c.items[i].id, id);
    strcpy(c.items[i].label, label);
    strcpy(c.items[i].oledLabel, oled);
    c.items[i].enabled = true;
    c.items[i].switchIndex = (uint8_t)i;
  };
  item(0, "wallet", "\xEC\xA7\x80\xEA\xB0\x91", "Wallet");        // 지갑
  item(1, "keys", "\xEC\x97\xB4\xEC\x87\xA0", "Keys");            // 열쇠
  item(2, "umbrella", "\xEC\x9A\xB0\xEC\x82\xB0", "Umbrella");    // 우산
  using M = BehaviorSpec::Motion;
  using I = BehaviorSpec::Intensity;
  using P = LedSpec::Pattern;
  c.missingItem = {M::Pointing, I::Medium, 2, 5000, {80, P::Pulse}, true};
  c.allReady = {M::Nodding, I::Medium, 2, 2500, {60, P::Steady}, true};
  c.doorWarning = {M::Shaking, I::High, 3, 4000, {100, P::Blink}, true};
  c.checkDelayMs = 200;
  c.repeatIntervalMs = 15000;
  c.presenceTimeoutMs = 20000;
  c.pirCooldownMs = 3000;
  c.idleLedBrightness = 30;
  c.panRest = 90;
  c.panUser = 90;
  c.panSlots[0] = 50;
  c.panSlots[1] = 90;
  c.panSlots[2] = 130;
  c.tiltRest = 90;
  c.tiltDown = 110;
  return c;
}

namespace {

struct Ctx {
  const char* err = nullptr;
  bool fail(const char* msg) {
    if (!err) err = msg;
    return false;
  }
};

bool getInt(Ctx& x, JsonVariantConst v, long lo, long hi, long& out, const char* msg) {
  if (!v.is<long>()) return x.fail(msg);
  long n = v.as<long>();
  if (n < lo || n > hi) return x.fail(msg);
  out = n;
  return true;
}

bool getBool(Ctx& x, JsonVariantConst v, bool& out, const char* msg) {
  if (!v.is<bool>()) return x.fail(msg);
  out = v.as<bool>();
  return true;
}

// Structural UTF-8 check: ASCII, or lead 110xxxxx/1110xxxx/11110xxx followed by the right
// number of 10xxxxxx continuations. Rejects stray continuations, 0xC0/0xC1/0xF5-0xFF, truncation.
bool validUtf8(const char* s, size_t n) {
  size_t i = 0;
  while (i < n) {
    unsigned char b = (unsigned char)s[i];
    size_t extra;
    if (b < 0x80) extra = 0;
    else if (b >= 0xC2 && b <= 0xDF) extra = 1;
    else if ((b & 0xF0) == 0xE0) extra = 2;
    else if (b >= 0xF0 && b <= 0xF4) extra = 3;
    else return false;
    // s is NUL-terminated (s[n] == 0), so a truncated sequence hits a non-continuation byte.
    for (size_t k = 1; k <= extra; k++)
      if (((unsigned char)s[i + k] & 0xC0) != 0x80) return false;
    i += extra + 1;
  }
  return true;
}

bool getStr(Ctx& x, JsonVariantConst v, size_t minLen, size_t maxLen, bool asciiOnly, char* dst,
            const char* msg) {
  if (!v.is<const char*>()) return x.fail(msg);
  JsonString js = v.as<JsonString>();
  const char* s = js.c_str();
  size_t n = js.size();
  // A decoded "\u0000" would make strlen() shorter than size(): reject embedded NULs.
  if (s == nullptr || n != strlen(s)) return x.fail(msg);
  if (n < minLen || n > maxLen) return x.fail(msg);
  if (asciiOnly)
    for (size_t i = 0; i < n; i++)
      if ((unsigned char)s[i] < 0x20 || (unsigned char)s[i] > 0x7E) return x.fail(msg);
  if (!asciiOnly && !validUtf8(s, n)) return x.fail(msg);
  memcpy(dst, s, n);
  dst[n] = 0;
  return true;
}

// Exact full-length match of a JSON string against a name table; returns index or -1.
int matchEnum(JsonVariantConst v, const char* const* names, int count) {
  if (!v.is<const char*>()) return -1;
  JsonString js = v.as<JsonString>();
  for (int i = 0; i < count; i++) {
    size_t len = strlen(names[i]);
    if (js.size() == len && memcmp(js.c_str(), names[i], len) == 0) return i;
  }
  return -1;
}

#define U8(dst, v, lo, hi, msg)                           \
  do {                                                    \
    long _n;                                              \
    if (!getInt(x, v, lo, hi, _n, msg)) return false;     \
    dst = (uint8_t)_n;                                    \
  } while (0)
#define U16(dst, v, lo, hi, msg)                          \
  do {                                                    \
    long _n;                                              \
    if (!getInt(x, v, lo, hi, _n, msg)) return false;     \
    dst = (uint16_t)_n;                                   \
  } while (0)
#define U16_STEP20(dst, v, lo, hi, msg)                                  \
  do {                                                                   \
    long _n;                                                             \
    if (!getInt(x, v, lo, hi, _n, msg)) return false;                    \
    if (_n % 20 != 0) return x.fail(msg " (must be a multiple of 20)");  \
    dst = (uint16_t)_n;                                                  \
  } while (0)
#define U32_STEP20(dst, v, lo, hi, msg)                                  \
  do {                                                                   \
    long _n;                                                             \
    if (!getInt(x, v, lo, hi, _n, msg)) return false;                    \
    if (_n % 20 != 0) return x.fail(msg " (must be a multiple of 20)");  \
    dst = (uint32_t)_n;                                                  \
  } while (0)

bool parseBehavior(Ctx& x, JsonVariantConst b, BehaviorSpec& o, const char* what) {
  // `what` is only used to choose static messages below.
  (void)what;
  if (!b.is<JsonObjectConst>()) return x.fail("behavior must be an object");
  static const char* const kMotion[] = {"pointing", "nodding", "shaking", "none"};
  static const char* const kIntensity[] = {"low", "medium", "high"};
  int mi = matchEnum(b["motion"], kMotion, 4);
  if (mi < 0) return x.fail("behavior.motion invalid");
  o.motion = (BehaviorSpec::Motion)mi;
  int ii = matchEnum(b["intensity"], kIntensity, 3);
  if (ii < 0) return x.fail("behavior.intensity invalid");
  o.intensity = (BehaviorSpec::Intensity)ii;
  U8(o.repeat, b["repeat"], 1, 5, "behavior.repeat out of range 1..5");
  U16_STEP20(o.durationMs, b["durationMs"], 500, 10000, "behavior.durationMs out of range 500..10000");
  JsonVariantConst led = b["led"];
  if (!led.is<JsonObjectConst>()) return x.fail("behavior.led missing");
  U8(o.led.brightness, led["brightness"], 0, 100, "behavior.led.brightness out of range 0..100");
  static const char* const kPattern[] = {"steady", "pulse", "blink"};
  int pi = matchEnum(led["pattern"], kPattern, 3);
  if (pi < 0) return x.fail("behavior.led.pattern invalid");
  o.led.pattern = (LedSpec::Pattern)pi;
  if (!getBool(x, b["showReasonOnOled"], o.showReasonOnOled, "behavior.showReasonOnOled invalid"))
    return false;
  return true;
}

// JS string length (UTF-16 units) of a UTF-8 string: schema max() counts these, not bytes.
size_t utf16Units(const char* s, size_t n) {
  size_t u = 0;
  for (size_t i = 0; i < n; i++) {
    unsigned char b = (unsigned char)s[i];
    if ((b & 0xC0) == 0x80) continue;  // continuation byte
    u += (b >= 0xF0) ? 2 : 1;          // 4-byte lead = surrogate pair
  }
  return u;
}

// Mirrors the schema's id enum (packages/lamp-schema/src/config.ts).
bool isKnownItemId(const char* id) {
  static const char* const kItemIds[] = {"wallet", "keys", "umbrella", "earbuds", "custom"};
  for (const char* k : kItemIds)
    if (strcmp(id, k) == 0) return true;
  return false;
}

bool parseInto(Ctx& x, JsonVariantConst r, LampConfig& c) {
  if (!r.is<JsonObjectConst>()) return x.fail("config must be an object");
  U8(c.schemaVersion, r["schemaVersion"], 1, 1, "schemaVersion must be 1");
  if (!getStr(x, r["name"], 1, sizeof(c.name) - 1, false, c.name, "name invalid")) return false;
  if (utf16Units(c.name, strlen(c.name)) > 20) return x.fail("name invalid");

  JsonArrayConst items = r["items"];
  if (items.isNull()) return x.fail("items missing");
  size_t n = items.size();
  if (n < 1 || n > 3) return x.fail("items must have 1..3 entries");
  c.itemCount = (uint8_t)n;
  bool used[3] = {false, false, false};
  for (size_t i = 0; i < n; i++) {
    JsonVariantConst it = items[i];
    if (!it.is<JsonObjectConst>()) return x.fail("items[] must be objects");
    ItemSlot& s = c.items[i];
    if (!getStr(x, it["id"], 1, 11, false, s.id, "items[].id invalid")) return false;
    if (!isKnownItemId(s.id)) return x.fail("items[].id invalid");
    if (!getStr(x, it["label"], 1, sizeof(s.label) - 1, false, s.label, "items[].label invalid")) return false;
    if (utf16Units(s.label, strlen(s.label)) > 12) return x.fail("items[].label invalid");
    if (!getStr(x, it["oledLabel"], 1, 10, true, s.oledLabel,
                "items[].oledLabel must be ASCII 1..10 chars"))
      return false;
    if (!getBool(x, it["enabled"], s.enabled, "items[].enabled invalid")) return false;
    U8(s.switchIndex, it["switchIndex"], 0, 2, "items[].switchIndex out of range 0..2");
    if (used[s.switchIndex]) return x.fail("items[].switchIndex must be unique");
    used[s.switchIndex] = true;
  }

  JsonVariantConst bh = r["behaviors"];
  if (!bh.is<JsonObjectConst>()) return x.fail("behaviors missing");
  if (!parseBehavior(x, bh["missingItem"], c.missingItem, "missingItem")) return false;
  if (!parseBehavior(x, bh["allReady"], c.allReady, "allReady")) return false;
  if (!parseBehavior(x, bh["doorWarning"], c.doorWarning, "doorWarning")) return false;

  JsonVariantConst t = r["timing"];
  if (!t.is<JsonObjectConst>()) return x.fail("timing missing");
  U16_STEP20(c.checkDelayMs, t["checkDelayMs"], 0, 3000, "timing.checkDelayMs out of range 0..3000");
  U32_STEP20(c.repeatIntervalMs, t["repeatIntervalMs"], 1000, 120000,
             "timing.repeatIntervalMs out of range 1000..120000");
  U32_STEP20(c.presenceTimeoutMs, t["presenceTimeoutMs"], 1000, 300000,
             "timing.presenceTimeoutMs out of range 1000..300000");
  U32_STEP20(c.pirCooldownMs, t["pirCooldownMs"], 0, 60000,
             "timing.pirCooldownMs out of range 0..60000");

  JsonVariantConst idle = r["idle"];
  if (!idle.is<JsonObjectConst>()) return x.fail("idle missing");
  U8(c.idleLedBrightness, idle["ledBrightness"], 0, 100, "idle.ledBrightness out of range 0..100");

  JsonVariantConst cal = r["calibration"];
  if (!cal.is<JsonObjectConst>()) return x.fail("calibration missing");
  JsonVariantConst pan = cal["pan"];
  JsonVariantConst tilt = cal["tilt"];
  if (!pan.is<JsonObjectConst>()) return x.fail("calibration.pan missing");
  if (!tilt.is<JsonObjectConst>()) return x.fail("calibration.tilt missing");
  U8(c.panRest, pan["rest"], 0, 180, "calibration.pan.rest out of range 0..180");
  U8(c.panUser, pan["user"], 0, 180, "calibration.pan.user out of range 0..180");
  JsonArrayConst slots = pan["slots"];
  if (slots.isNull() || slots.size() != 3) return x.fail("calibration.pan.slots must have 3 entries");
  for (size_t i = 0; i < 3; i++)
    U8(c.panSlots[i], slots[i], 0, 180, "calibration.pan.slots out of range 0..180");
  U8(c.tiltRest, tilt["rest"], 0, 180, "calibration.tilt.rest out of range 0..180");
  U8(c.tiltDown, tilt["down"], 0, 180, "calibration.tilt.down out of range 0..180");
  return true;
}

const char* motionStr(BehaviorSpec::Motion m) {
  switch (m) {
    case BehaviorSpec::Motion::Pointing: return "pointing";
    case BehaviorSpec::Motion::Nodding: return "nodding";
    case BehaviorSpec::Motion::Shaking: return "shaking";
    default: return "none";
  }
}
const char* intensityStr(BehaviorSpec::Intensity i) {
  switch (i) {
    case BehaviorSpec::Intensity::Low: return "low";
    case BehaviorSpec::Intensity::Medium: return "medium";
    default: return "high";
  }
}
const char* patternStr(LedSpec::Pattern p) {
  switch (p) {
    case LedSpec::Pattern::Steady: return "steady";
    case LedSpec::Pattern::Pulse: return "pulse";
    default: return "blink";
  }
}

void behaviorToJson(const BehaviorSpec& b, JsonObject o) {
  o["motion"] = motionStr(b.motion);
  o["intensity"] = intensityStr(b.intensity);
  o["repeat"] = b.repeat;
  o["durationMs"] = b.durationMs;
  JsonObject led = o["led"].to<JsonObject>();
  led["brightness"] = b.led.brightness;
  led["pattern"] = patternStr(b.led.pattern);
  o["showReasonOnOled"] = b.showReasonOnOled;
}

}  // namespace

bool parseLampConfigVariant(JsonVariantConst root, LampConfig& out, const char** error) {
  Ctx x;
  LampConfig tmp;
  memset(&tmp, 0, sizeof(tmp));
  if (!parseInto(x, root, tmp)) {
    if (error) *error = x.err ? x.err : "invalid config";
    return false;
  }
  out = tmp;
  return true;
}

bool parseLampConfig(const char* json, LampConfig& out, const char** error) {
  JsonDocument doc;
  DeserializationError e = deserializeJson(doc, json);
  if (e) {
    if (error) *error = "invalid JSON";
    return false;
  }
  return parseLampConfigVariant(doc.as<JsonVariantConst>(), out, error);
}

void lampConfigToJson(const LampConfig& c, JsonDocument& doc) {
  doc["schemaVersion"] = c.schemaVersion;
  doc["name"] = c.name;
  JsonArray items = doc["items"].to<JsonArray>();
  for (uint8_t i = 0; i < c.itemCount; i++) {
    JsonObject o = items.add<JsonObject>();
    o["id"] = c.items[i].id;
    o["label"] = c.items[i].label;
    o["oledLabel"] = c.items[i].oledLabel;
    o["enabled"] = c.items[i].enabled;
    o["switchIndex"] = c.items[i].switchIndex;
  }
  JsonObject bh = doc["behaviors"].to<JsonObject>();
  behaviorToJson(c.missingItem, bh["missingItem"].to<JsonObject>());
  behaviorToJson(c.allReady, bh["allReady"].to<JsonObject>());
  behaviorToJson(c.doorWarning, bh["doorWarning"].to<JsonObject>());
  JsonObject t = doc["timing"].to<JsonObject>();
  t["checkDelayMs"] = c.checkDelayMs;
  t["repeatIntervalMs"] = c.repeatIntervalMs;
  t["presenceTimeoutMs"] = c.presenceTimeoutMs;
  t["pirCooldownMs"] = c.pirCooldownMs;
  doc["idle"]["ledBrightness"] = c.idleLedBrightness;
  JsonObject pan = doc["calibration"]["pan"].to<JsonObject>();
  pan["rest"] = c.panRest;
  pan["user"] = c.panUser;
  JsonArray slots = pan["slots"].to<JsonArray>();
  for (int i = 0; i < 3; i++) slots.add(c.panSlots[i]);
  JsonObject tilt = doc["calibration"]["tilt"].to<JsonObject>();
  tilt["rest"] = c.tiltRest;
  tilt["down"] = c.tiltDown;
}

#ifdef NATIVE_TEST
void serializeLampConfigToString(const LampConfig& cfg, std::string& out) {
  JsonDocument doc;
  lampConfigToJson(cfg, doc);
  out.clear();
  serializeJson(doc, out);
}
#else
void serializeLampConfig(const LampConfig& cfg, Print& out) {
  JsonDocument doc;
  lampConfigToJson(cfg, doc);
  serializeJson(doc, out);
}
#endif

#ifdef ARDUINO_ARCH_ESP32
#include <Preferences.h>

bool loadLampConfigFromNvs(LampConfig& out) {
  Preferences prefs;
  if (!prefs.begin("lamp", true)) return false;
  String s = prefs.getString("config", "");
  prefs.end();
  if (s.length() == 0) return false;
  const char* err = nullptr;
  return parseLampConfig(s.c_str(), out, &err);
}

bool saveLampConfigToNvs(const LampConfig& cfg) {
  JsonDocument doc;
  lampConfigToJson(cfg, doc);
  String s;
  serializeJson(doc, s);
  Preferences prefs;
  if (!prefs.begin("lamp", false)) return false;
  size_t n = prefs.putString("config", s);
  prefs.end();
  return n == s.length();
}
#endif
