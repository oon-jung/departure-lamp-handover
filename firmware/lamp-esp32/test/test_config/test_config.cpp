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
  TEST_ASSERT_NOT_NULL(strstr(err, "oledLabel"));
  TEST_ASSERT_EQUAL_STRING("Keys", c.items[1].oledLabel);  // untouched on failure
}

void test_reject_short_duration() {
  std::string json = replaceOnce(readFixture(), "\"durationMs\": 5000", "\"durationMs\": 400");
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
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
  TEST_ASSERT_NOT_NULL(strstr(err, "switchIndex"));
}

void test_reject_bad_enum() {
  std::string json = replaceOnce(readFixture(), "\"pointing\"", "\"flying\"");
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(strstr(err, "motion"));
}

void test_reject_missing_field() {
  std::string json = replaceOnce(readFixture(), "\"checkDelayMs\"", "\"checkDelayMsX\"");
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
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
  TEST_ASSERT_NOT_NULL(strstr(err, "repeatIntervalMs"));
}

void test_reject_presence_timeout_300020() {
  std::string json = replaceOnce(readFixture(), "\"presenceTimeoutMs\": 20000", "\"presenceTimeoutMs\": 300020");
  LampConfig c{};
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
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
  return UNITY_END();
}
