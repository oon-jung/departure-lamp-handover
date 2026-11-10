#include <unity.h>
#include <fstream>
#include <sstream>
#include <string>
#include <cstring>
#include "config/LampConfig.h"
#include "config/ConfigStore.h"

static std::string readFixture() {
  // pio test runs the binary with cwd = project dir (the repo path contains
  // spaces/brackets, so a -DFIXTURE_DIR define cannot be quoted reliably).
  std::ifstream f("test/fixtures/default-config.json");
  std::stringstream ss;
  ss << f.rdbuf();
  return ss.str();
}

static std::string replaceOnce(std::string s, const std::string& a, const std::string& b) {
  size_t p = s.find(a);
  if (p != std::string::npos) s.replace(p, a.size(), b);
  return s;
}

void setUp() {}
void tearDown() {}

void test_parse_default_fixture() {
  std::string json = readFixture();
  TEST_ASSERT_TRUE(json.size() > 100);
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_TRUE_MESSAGE(parseLampConfig(json.c_str(), c, &err), err ? err : "");
  TEST_ASSERT_EQUAL_UINT8(3, c.itemCount);
  TEST_ASSERT_EQUAL_STRING("Keys", c.items[1].oledLabel);
  TEST_ASSERT_EQUAL_UINT8(1, c.items[1].switchIndex);
  TEST_ASSERT_TRUE(c.missingItem.motion == BehaviorSpec::Motion::Pointing);
  TEST_ASSERT_TRUE(c.doorWarning.led.pattern == LedSpec::Pattern::Blink);
  TEST_ASSERT_EQUAL_UINT16(200, c.checkDelayMs);
  TEST_ASSERT_EQUAL_UINT8(130, c.panSlots[2]);
  TEST_ASSERT_EQUAL_UINT8(110, c.tiltDown);
}

void test_reject_long_oled_label() {
  std::string json = replaceOnce(readFixture(), "\"Keys\"", "\"ABCDEFGHIJK\"");
  LampConfig c = defaultLampConfig();
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "oledLabel"));
  TEST_ASSERT_EQUAL_STRING("Keys", c.items[1].oledLabel);  // untouched on failure
}

void test_reject_short_duration() {
  std::string json = replaceOnce(readFixture(), "\"durationMs\": 5000", "\"durationMs\": 400");
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "durationMs"));
}

void test_reject_duration_not_multiple_of_20() {
  std::string json = replaceOnce(readFixture(), "\"durationMs\": 5000", "\"durationMs\": 5010");
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
}

void test_reject_duplicate_switch_index() {
  std::string json = replaceOnce(readFixture(), "\"switchIndex\": 1", "\"switchIndex\": 0");
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "switchIndex"));
}

void test_reject_bad_enum() {
  std::string json = replaceOnce(readFixture(), "\"pointing\"", "\"flying\"");
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "motion"));
}

void test_reject_missing_field() {
  std::string json = replaceOnce(readFixture(), "\"checkDelayMs\"", "\"checkDelayMsX\"");
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "checkDelayMs"));
}

void test_presence_timeout_max_round_trips() {
  std::string json = replaceOnce(readFixture(), "\"presenceTimeoutMs\": 20000", "\"presenceTimeoutMs\": 300000");
  LampConfig a{}, b{};
  const char* err = nullptr;
  TEST_ASSERT_TRUE_MESSAGE(parseLampConfig(json.c_str(), a, &err), err ? err : "");
  TEST_ASSERT_EQUAL_UINT32(300000, a.presenceTimeoutMs);
  std::string out;
  serializeLampConfigToString(a, out);
  TEST_ASSERT_TRUE_MESSAGE(parseLampConfig(out.c_str(), b, &err), err ? err : "");
  TEST_ASSERT_EQUAL_UINT32(300000, b.presenceTimeoutMs);
  TEST_ASSERT_EQUAL_MEMORY(&a, &b, sizeof(LampConfig));
}

void test_reject_repeat_interval_999() {
  std::string json = replaceOnce(readFixture(), "\"repeatIntervalMs\": 15000", "\"repeatIntervalMs\": 999");
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "repeatIntervalMs"));
}

void test_reject_presence_timeout_300020() {
  std::string json = replaceOnce(readFixture(), "\"presenceTimeoutMs\": 20000", "\"presenceTimeoutMs\": 300020");
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "presenceTimeoutMs"));
}

void test_round_trip() {
  LampConfig a{};
  const char* err = nullptr;
  std::string json = readFixture();
  TEST_ASSERT_TRUE(parseLampConfig(json.c_str(), a, &err));
  std::string out;
  serializeLampConfigToString(a, out);
  TEST_ASSERT_TRUE(out.find('\n') == std::string::npos);
  LampConfig b{};
  TEST_ASSERT_TRUE_MESSAGE(parseLampConfig(out.c_str(), b, &err), err ? err : "");
  TEST_ASSERT_EQUAL_MEMORY(&a, &b, sizeof(LampConfig));
}

void test_default_matches_fixture() {
  LampConfig a{};
  const char* err = nullptr;
  std::string json = readFixture();
  TEST_ASSERT_TRUE(parseLampConfig(json.c_str(), a, &err));
  LampConfig d = defaultLampConfig();
  std::string s1, s2;
  serializeLampConfigToString(a, s1);
  serializeLampConfigToString(d, s2);
  TEST_ASSERT_EQUAL_STRING(s1.c_str(), s2.c_str());
}

static bool parseFails(const std::string& json, const char* needle = nullptr) {
  LampConfig c{};
  const char* err = nullptr;
  if (parseLampConfig(json.c_str(), c, &err)) return false;
  if (!err) return false;
  return !needle || strstr(err, needle) != nullptr;
}
static bool parses(const std::string& json) {
  LampConfig c{};
  const char* err = nullptr;
  return parseLampConfig(json.c_str(), c, &err);
}

void test_reject_nul_in_oled_label() {
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), "\"Keys\"", "\"Keys\\u0000BAD\""), "oledLabel"));
}
void test_reject_nul_in_enum() {
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), "\"pointing\"", "\"pointing\\u0000x\""), "motion"));
}
void test_reject_nul_in_id_label_name() {
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), "\"keys\"", "\"ke\\u0000ys\"")));
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), "\"\xEC\x97\xB4\xEC\x87\xA0\"", "\"a\\u0000b\"")));
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), "\"name\": \"", "\"name\": \"x\\u0000")));
}
void test_reject_items_length_0_and_4() {
  std::string j = readFixture();
  size_t a = j.find("\"items\": [");
  size_t b = j.find("\"behaviors\"");
  std::string empty = j.substr(0, a) + "\"items\": [],\n  " + j.substr(b);
  TEST_ASSERT_TRUE(parseFails(empty, "items"));
  std::string four = j.substr(0, a) +
    "\"items\": [{\"id\":\"a\",\"label\":\"a\",\"oledLabel\":\"a\",\"enabled\":true,\"switchIndex\":0},"
    "{\"id\":\"b\",\"label\":\"b\",\"oledLabel\":\"b\",\"enabled\":true,\"switchIndex\":1},"
    "{\"id\":\"c\",\"label\":\"c\",\"oledLabel\":\"c\",\"enabled\":true,\"switchIndex\":2},"
    "{\"id\":\"d\",\"label\":\"d\",\"oledLabel\":\"d\",\"enabled\":true,\"switchIndex\":2}],\n  " + j.substr(b);
  TEST_ASSERT_TRUE(parseFails(four, "items"));
}
void test_timing_boundaries() {
  std::string f = readFixture();
  TEST_ASSERT_TRUE(parses(replaceOnce(f, "\"repeatIntervalMs\": 15000", "\"repeatIntervalMs\": 120000")));
  TEST_ASSERT_TRUE(parseFails(replaceOnce(f, "\"repeatIntervalMs\": 15000", "\"repeatIntervalMs\": 120020"), "repeatIntervalMs"));
  TEST_ASSERT_TRUE(parses(replaceOnce(f, "\"pirCooldownMs\": 3000", "\"pirCooldownMs\": 60000")));
  TEST_ASSERT_TRUE(parseFails(replaceOnce(f, "\"pirCooldownMs\": 3000", "\"pirCooldownMs\": 60020"), "pirCooldownMs"));
  TEST_ASSERT_TRUE(parses(replaceOnce(f, "\"pirCooldownMs\": 3000", "\"pirCooldownMs\": 0")));
  TEST_ASSERT_TRUE(parseFails(replaceOnce(f, "\"repeatIntervalMs\": 15000", "\"repeatIntervalMs\": 1010"), "repeatIntervalMs"));
}
static std::string repeatUtf8(const char* ch, int n) {
  std::string out;
  for (int i = 0; i < n; i++) out += ch;
  return out;
}
static const char* kGa = "\xEA\xB0\x80";  // U+AC00 "가", 3 UTF-8 bytes
static const char* kDefaultName = "\"name\": \"\xEA\xB8\xB0\xEB\xB3\xB8 \xEC\x84\xA4\xEC\xA0\x95\"";

void test_korean_name_20_chars_round_trips() {
  std::string name = repeatUtf8(kGa, 20);  // schema max 20 chars = 60 bytes
  std::string json = replaceOnce(readFixture(), kDefaultName, "\"name\": \"" + name + "\"");
  TEST_ASSERT_TRUE(json.find(name) != std::string::npos);
  LampConfig a{}, b{};
  const char* err = nullptr;
  TEST_ASSERT_TRUE_MESSAGE(parseLampConfig(json.c_str(), a, &err), err ? err : "");
  TEST_ASSERT_EQUAL_STRING(name.c_str(), a.name);
  std::string out;
  serializeLampConfigToString(a, out);
  TEST_ASSERT_TRUE_MESSAGE(parseLampConfig(out.c_str(), b, &err), err ? err : "");
  TEST_ASSERT_EQUAL_STRING(name.c_str(), b.name);
}
void test_reject_name_63_bytes_21_chars() {
  // 21 Korean chars = 63 bytes fit the 64-byte buffer but exceed the schema's 20-char max.
  std::string at63 = repeatUtf8(kGa, 21);
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), kDefaultName, "\"name\": \"" + at63 + "\""), "name"));
  // Over the buffer (64+ bytes) is still rejected.
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), kDefaultName, "\"name\": \"" + at63 + "x\""), "name"));
}
void test_korean_label_12_chars_round_trips() {
  std::string label = repeatUtf8(kGa, 12);  // schema max 12 chars = 36 bytes
  std::string json = replaceOnce(readFixture(), "\"\xEC\x97\xB4\xEC\x87\xA0\"", "\"" + label + "\"");
  LampConfig a{};
  const char* err = nullptr;
  TEST_ASSERT_TRUE_MESSAGE(parseLampConfig(json.c_str(), a, &err), err ? err : "");
  TEST_ASSERT_EQUAL_STRING(label.c_str(), a.items[1].label);
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), "\"\xEC\x97\xB4\xEC\x87\xA0\"",
                                          "\"" + repeatUtf8("z", 40) + "\""),
                              "label"));
}
void test_reject_control_byte_oled_label() {
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), "\"Keys\"", "\"K\\tys\""), "oledLabel"));
}
void test_reject_non_ascii_oled_label() {
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), "\"Keys\"", "\"K\xC3\xA9ys\""), "oledLabel"));
}

void test_reject_empty_name() {
  std::string json = replaceOnce(readFixture(), "\"name\": \"기본 설정\"", "\"name\": \"\"");
  TEST_ASSERT_TRUE(json != readFixture());
  LampConfig c = defaultLampConfig();
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "name"));
  TEST_ASSERT_EQUAL_STRING(defaultLampConfig().name, c.name);  // untouched on failure
}
void test_reject_unknown_item_id() {
  std::string json = replaceOnce(readFixture(), "\"id\": \"keys\"", "\"id\": \"phone\"");
  TEST_ASSERT_TRUE(json != readFixture());
  LampConfig c = defaultLampConfig();
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "items[].id"));
  TEST_ASSERT_EQUAL_STRING("keys", c.items[1].id);
}

void test_reject_name_21_ascii_chars() {
  std::string json = replaceOnce(readFixture(), "\"name\": \"기본 설정\"", "\"name\": \"" + std::string(21, 'a') + "\"");
  TEST_ASSERT_TRUE(json != readFixture());
  LampConfig c = defaultLampConfig();
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "name"));
  TEST_ASSERT_EQUAL_STRING(defaultLampConfig().name, c.name);
}
void test_accept_name_20_ascii_chars() {
  std::string nm(20, 'a');
  std::string json = replaceOnce(readFixture(), "\"name\": \"기본 설정\"", "\"name\": \"" + nm + "\"");
  TEST_ASSERT_TRUE(json != readFixture());
  LampConfig c = defaultLampConfig();
  const char* err = nullptr;
  TEST_ASSERT_TRUE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_EQUAL_STRING(nm.c_str(), c.name);
}
void test_reject_label_13_ascii_chars() {
  std::string json = replaceOnce(readFixture(), "\"label\": \"열쇠\"", "\"label\": \"" + std::string(13, 'b') + "\"");
  TEST_ASSERT_TRUE(json != readFixture());
  LampConfig c = defaultLampConfig();
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "label"));
}

void test_reject_invalid_utf8_name() {
  // Raw 0x80 = stray continuation byte (ArduinoJson copies bytes verbatim).
  std::string json = replaceOnce(readFixture(), "\"name\": \"기본 설정\"", "\"name\": \"a\x80" "b\"");
  TEST_ASSERT_TRUE(json != readFixture());
  LampConfig c = defaultLampConfig();
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "name"));
  TEST_ASSERT_EQUAL_STRING(defaultLampConfig().name, c.name);
  // Truncated 3-byte sequence and invalid lead 0xC0 are rejected too.
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), "\"name\": \"기본 설정\"", "\"name\": \"a\xEA\xB0\""), "name"));
  TEST_ASSERT_TRUE(parseFails(replaceOnce(readFixture(), "\"name\": \"기본 설정\"", "\"name\": \"a\xC0\x80\""), "name"));
}
static const char* kEmoji = "\xF0\x9F\x98\x80";  // U+1F600, 4 bytes, 2 UTF-16 units
void test_name_10_emoji_accepted_11_rejected() {
  std::string ok = repeatUtf8(kEmoji, 10);
  std::string json = replaceOnce(readFixture(), "\"name\": \"기본 설정\"", "\"name\": \"" + ok + "\"");
  TEST_ASSERT_TRUE(json != readFixture());
  LampConfig a{}, b{};
  const char* err = nullptr;
  TEST_ASSERT_TRUE_MESSAGE(parseLampConfig(json.c_str(), a, &err), err ? err : "");
  TEST_ASSERT_EQUAL_STRING(ok.c_str(), a.name);
  std::string out;
  serializeLampConfigToString(a, out);
  TEST_ASSERT_TRUE_MESSAGE(parseLampConfig(out.c_str(), b, &err), err ? err : "");
  TEST_ASSERT_EQUAL_STRING(ok.c_str(), b.name);
  std::string bad = replaceOnce(readFixture(), "\"name\": \"기본 설정\"", "\"name\": \"" + repeatUtf8(kEmoji, 11) + "\"");
  TEST_ASSERT_TRUE(parseFails(bad, "name"));
}
void test_label_6_emoji_accepted_7_rejected() {
  std::string ok = repeatUtf8(kEmoji, 6);
  std::string json = replaceOnce(readFixture(), "\"label\": \"열쇠\"", "\"label\": \"" + ok + "\"");
  TEST_ASSERT_TRUE(json != readFixture());
  LampConfig a{}, b{};
  const char* err = nullptr;
  TEST_ASSERT_TRUE_MESSAGE(parseLampConfig(json.c_str(), a, &err), err ? err : "");
  TEST_ASSERT_EQUAL_STRING(ok.c_str(), a.items[1].label);
  std::string out;
  serializeLampConfigToString(a, out);
  TEST_ASSERT_TRUE_MESSAGE(parseLampConfig(out.c_str(), b, &err), err ? err : "");
  TEST_ASSERT_EQUAL_STRING(ok.c_str(), b.items[1].label);
  std::string bad = replaceOnce(readFixture(), "\"label\": \"열쇠\"", "\"label\": \"" + repeatUtf8(kEmoji, 7) + "\"");
  TEST_ASSERT_TRUE(parseFails(bad, "label"));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_parse_default_fixture);
  RUN_TEST(test_reject_long_oled_label);
  RUN_TEST(test_reject_short_duration);
  RUN_TEST(test_reject_duration_not_multiple_of_20);
  RUN_TEST(test_reject_duplicate_switch_index);
  RUN_TEST(test_reject_bad_enum);
  RUN_TEST(test_reject_missing_field);
  RUN_TEST(test_presence_timeout_max_round_trips);
  RUN_TEST(test_reject_repeat_interval_999);
  RUN_TEST(test_reject_presence_timeout_300020);
  RUN_TEST(test_round_trip);
  RUN_TEST(test_default_matches_fixture);
  RUN_TEST(test_reject_nul_in_oled_label);
  RUN_TEST(test_reject_nul_in_enum);
  RUN_TEST(test_reject_nul_in_id_label_name);
  RUN_TEST(test_reject_items_length_0_and_4);
  RUN_TEST(test_reject_empty_name);
  RUN_TEST(test_reject_unknown_item_id);
  RUN_TEST(test_reject_name_21_ascii_chars);
  RUN_TEST(test_accept_name_20_ascii_chars);
  RUN_TEST(test_reject_label_13_ascii_chars);
  RUN_TEST(test_reject_invalid_utf8_name);
  RUN_TEST(test_name_10_emoji_accepted_11_rejected);
  RUN_TEST(test_label_6_emoji_accepted_7_rejected);
  RUN_TEST(test_timing_boundaries);
  RUN_TEST(test_reject_non_ascii_oled_label);
  RUN_TEST(test_korean_name_20_chars_round_trips);
  RUN_TEST(test_reject_name_63_bytes_21_chars);
  RUN_TEST(test_korean_label_12_chars_round_trips);
  RUN_TEST(test_reject_control_byte_oled_label);
  return UNITY_END();
}
