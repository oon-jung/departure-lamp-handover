# firmware 규칙

루트 `CLAUDE.md`를 먼저 따른다. 프로젝트는 `firmware/lamp-esp32` (PlatformIO, 환경 `esp32dev`, `native`).

- 메인 루프는 20 ms 틱. 루프 안에서 `delay()` 같은 블로킹 호출을 쓰지 않는다. 타이밍은 `millis()` 기준.
- JSON은 `JsonDocument`만 쓴다 (ArduinoJson 7). `StaticJsonDocument`/`DynamicJsonDocument`는 쓰지 않는다.
- 큰 setConfig 줄을 받기 위해 `Serial.begin()` 전에 `Serial.setRxBufferSize(4096)`을 호출한다.
- 센서 mock 모드를 먼저 만든다. 실제 센서 없이도 `mock`/`mode` 명령으로 상태 머신을 검증할 수 있어야 한다.
- 물리 의미는 루트 `CLAUDE.md`의 설계서 §3.0: 스위치 눌림(LOW) = `remaining`.
- 테스트 벡터: `packages/lamp-schema/vectors/*.json`. 펌웨어 모션 결과는 이 벡터와 허용 오차 내에서 일치해야 한다.
- `src/config/LampConfig.h`는 `@lamp/schema`와 맞춘다. 스키마가 바뀌면 같은 PR에서 갱신.
- 확인: `cd firmware/lamp-esp32 && pio test -e native`, ESP32 컴파일은 `pio run -e esp32dev`.

> **2026-12-12: 실제 보드는 아두이노 우노 R3다.** 수령 부품과 우노 핀맵은 `hardware/wiring.md` 첫 절. Plan 4 착수 시 `env:uno`를 추가하고 NVS·RX 버퍼 등 ESP32 전용 코드를 추상화한다. 우노는 SRAM 2 KB라 설정은 분할 수신 + 이진 구조체 EEPROM 저장, OLED는 U8x8을 쓴다. 아래 표는 ESP32 참고용.

## 핀맵 (설계서 §6.1, `hardware/wiring.md`와 동일)

| 기능 | GPIO | 비고 |
|------|------|------|
| Pan 서보 MG996R | GPIO 18 | LEDC PWM 50 Hz, 외부 5V |
| Tilt 서보 MG90S | GPIO 19 | LEDC PWM 50 Hz, 외부 5V |
| 물건 스위치 1 | GPIO 32 | active-low, 내부 풀업 |
| 물건 스위치 2 | GPIO 33 | active-low, 내부 풀업 |
| 물건 스위치 3 | GPIO 25 | active-low, 내부 풀업 |
| PIR HC-SR501 | GPIO 27 | HIGH = 감지 |
| 리드 스위치 | GPIO 26 | 내부 풀업, 문 열림 = HIGH |
| OLED SSD1306 SDA | GPIO 21 | I2C 0x3C |
| OLED SSD1306 SCL | GPIO 22 | I2C 0x3C |
| WS2812 데이터 | GPIO 23 | 5V 레벨 주의 |

피해야 할 핀: 0/2/5/12/15(부팅 스트래핑), 34~39(입력 전용, 풀업 없음), 6~11(플래시).
