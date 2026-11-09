# 배선과 텍스트 넷리스트

## 핀맵

[설계서 §6.1](../docs/02-design/features/departure-assistant-lamp.design.md)의 표를 그대로 옮겼다. 예비 4는 연결하지 않는다. 현재 펌웨어 `main.cpp`와 README에는 핀 정의가 없으므로 작업 명세의 핀 값을 배선 기준으로 사용한다.

| 기능 | GPIO | 비고 |
|------|:----:|------|
| Servo PAN (MG996R) | 18 | LEDC PWM 50 Hz, 외부 5V |
| Servo TILT (MG90S) | 19 | LEDC PWM 50 Hz, 외부 5V |
| Micro SW 1/2/3 | 32 / 33 / 25 | INPUT_PULLUP, 눌림 = LOW = 물건 있음 |
| PIR HC-SR501 | 27 | INPUT, HIGH = 감지. 센서 자체 지연 최소로 설정 |
| Reed switch | 26 | INPUT_PULLUP, 자석 떨어짐(문 열림) = HIGH |
| OLED SSD1306 | SDA 21 / SCL 22 | I2C 0x3C |
| LED (WS2812 데이터 또는 MOSFET 게이트) | 23 | WS2812면 5V 레벨 주의(대부분 3.3V 데이터로 동작) |
| 예비 (부저, Stretch S3) | 4 | |

피해야 할 핀: 0/2/5/12/15(부팅 스트래핑), 34~39(입력 전용·풀업 없음), 6~11(플래시). ESP32Servo와 LEDC LED를 함께 쓰면 `ESP32PWM::allocateTimer()`로 타이머를 분리한다.

## 전원과 입력 의미

**모든 GND는 반드시 공통으로 연결**

- ESP32는 USB 5 V로 전원을 공급한다.
- 서보는 별도 5 V ≥ 3 A 어댑터 → DC 잭 → 5 V 레일에서 공급한다. **서보 전원을 ESP32 5V 핀에서 공급하지 않는다.**
- 서보 레일의 V+와 GND 사이에 470 µF 전해 커패시터를 병렬 연결한다. 커패시터 +는 V+, −는 GND이며 극성과 정격 전압을 확인한다.
- OLED는 ESP32 3V3, PIR HC-SR501은 외부 5 V 레일에 연결한다. 설계 §6.2의 센서 전원 대안 중 5 V 입력을 사용하며 HC-SR501 OUT은 3.3 V 호환 신호다. ESP32 입력에 5 V 신호를 넣지 않는다.
- WS2812 링은 외부 5 V 레일에서 공급하며 데이터 입력 앞에 330 Ω 저항을 직렬 연결한다. 원문 표의 3.3 V 데이터 동작 설명은 모듈별 확인이 필요하며 불안정하면 3.3 V → 5 V 데이터 레벨 변환을 적용한다.
- 마이크로 스위치의 COM은 GND, NO는 입력에 연결하고 `INPUT_PULLUP`을 사용한다(active-low). 눌림 = LOW = 받침판에 물건이 남아 있음 = **REMAINING**(아직 안 챙김). 풀림 = HIGH = 물건을 집어 감 = **TAKEN**(챙김).
- 리드 스위치도 GND와 입력 사이에 연결하고 내부 풀업을 사용한다. 자석이 가까워 접점이 닫히면 LOW, 문이 열려 자석이 떨어지면 HIGH다.

## 텍스트 넷리스트

서보 신호선의 주황색 표기는 대표 색상이며 실제 제품의 선 표기를 확인한다. 각 줄은 한 연결을 뜻한다.

```text
ESP32 GPIO 18 -> MG996R signal (orange)
ESP32 GPIO 19 -> MG90S signal (orange)
ESP32 GPIO 32 -> Micro SW 1 NO
ESP32 GPIO 33 -> Micro SW 2 NO
ESP32 GPIO 25 -> Micro SW 3 NO
Micro SW 1 COM -> 공통 GND
Micro SW 2 COM -> 공통 GND
Micro SW 3 COM -> 공통 GND
ESP32 GPIO 27 -> HC-SR501 OUT (3.3 V 호환)
ESP32 GPIO 26 -> 리드 스위치 접점 A
리드 스위치 접점 B -> 공통 GND
ESP32 GPIO 21 -> SSD1306 SDA
ESP32 GPIO 22 -> SSD1306 SCL
ESP32 GPIO 23 -> 330 Ω 저항 입력
330 Ω 저항 출력 -> WS2812 DIN
USB 5 V -> ESP32 USB 커넥터
5 V ≥ 3 A 어댑터 + -> DC 잭 +
DC 잭 + -> 외부 5 V 레일
어댑터 − -> DC 잭 −
DC 잭 − -> 공통 GND
외부 5 V 레일 -> MG996R V+ (red)
외부 5 V 레일 -> MG90S V+ (red)
외부 5 V 레일 -> HC-SR501 VCC
외부 5 V 레일 -> WS2812 5V
외부 5 V 레일 -> 470 µF 커패시터 +
470 µF 커패시터 − -> 공통 GND
ESP32 3V3 -> SSD1306 VCC
ESP32 GND -> 공통 GND
MG996R GND -> 공통 GND
MG90S GND -> 공통 GND
HC-SR501 GND -> 공통 GND
SSD1306 GND -> 공통 GND
WS2812 GND -> 공통 GND
```
