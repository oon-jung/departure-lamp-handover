# 인수인계: 펌웨어 ↔ 웹 연결 구간 (2026-12-12)

> 이 저장소는 팀 전류애 "출발 도우미 램프"의 **2026-12-12 작업 상태 스냅샷**입니다. 원본 저장소에 커밋되지 않은 변경(램프 3D 모델 교체, 모바일 최적화, 새로고침 초기화)까지 모두 들어 있습니다.
> 이어서 할 일은 **펌웨어 동작 구현**과 **웹 → 램프 실물 연결 검증**입니다. 이 문서만 읽으면 실물 없이도 시작할 수 있게 썼습니다.

## 0. 한 장 요약

| 구간 | 상태 | 비고 |
|------|------|------|
| 웹 UI(채팅 → 설정 → 시뮬레이션 → 적용 5단계) | 완료, 배포됨 | https://departure-lamp.vercel.app |
| AI 제안(`/api/plan`, `LampConfig` 생성) | 완료 | Gemini/Claude/Codex/Ollama 어댑터, 기본 `stub` |
| 웹 → 램프 전송(Web Serial, NDJSON 프로토콜) | 완료 | `apps/web/src/lib/transport/*` |
| 펌웨어: 설정 수신·검증·NVS 저장, ping/getConfig | 완료 | `firmware/lamp-esp32/src/comm`, `src/config` |
| **펌웨어: 센서 → 상태 머신 → 서보·LED·OLED** | **미구현** | `main.cpp`의 `onTick()`이 비어 있음 |
| **펌웨어: `test`/`setServo`/`mock`/`mode`/`arm`/`getSensors` 명령, `evt:state`/`keyframe`/`sensors` 이벤트** | **미구현** | 웹은 이미 보내고 받을 준비가 되어 있음 |
| 실물 핀·각도 보정 | 미확인 | 실물이 있어야 함(§6) |

핵심 그림: **채팅 → AI가 `LampConfig` JSON 제안 → 사용자가 수락 → `/apply`에서 USB로 `setConfig` 전송 → 램프가 그 설정대로 센서를 읽고 움직임.** 마지막 "움직임"만 남았습니다.

## 1. 저장소 구조와 명령

```
packages/lamp-schema      @lamp/schema  LampConfig zod 스키마, JSON Schema, 시나리오 프리셋, 골든 테스트 벡터 (단일 진실 공급원)
packages/behavior-engine  @lamp/behavior-engine  상태 머신·모션 플레이어·buildTimeline() (순수 TS, 펌웨어가 이식할 원본)
apps/web                  Next.js 16 App Router. /chat /customize /simulate /apply, /api/plan
firmware/lamp-esp32       PlatformIO (esp32dev, native)
hardware                  BOM.md, wiring.md(핀맵·넷리스트), mechanics.md
docs                      기획서(01-plan), 설계서(02-design), 구현 계획(superpowers/plans)
```

```bash
pnpm install
pnpm test                 # 전체 테스트 (schema 29, engine 68, web 384)
pnpm build
tools/check.sh            # install + build + lint + test + pio test -e native (CI와 동일)
FULL=1 tools/check.sh     # + pio run -e esp32dev (ESP32 컴파일, 보드 불필요)
cd apps/web && cp .env.example .env.local && pnpm dev   # http://localhost:3000
```

필수 문서(순서대로): `CLAUDE.md`(규칙) → 설계서 `docs/02-design/features/departure-assistant-lamp.design.md` §3(계약)·§4.2(프로토콜)·§6(하드웨어) → `packages/lamp-schema/vectors/README.md`(엔진 규칙 4가지) → `firmware/CLAUDE.md`.

## 2. 데이터 계약: `LampConfig`

모든 층이 같은 JSON을 쓴다. 바꾸려면 `@lamp/schema`를 고치고 `pnpm gen`으로 JSON Schema·벡터·펌웨어 픽스처를 재생성한 뒤 `firmware/lamp-esp32/src/config/LampConfig.h`를 손으로 맞춘다(같은 PR 안에서).

주요 필드(설계서 §3.1):
- `items[]`: `id`, `label`, `oledLabel`(ASCII만), `switchIndex`(0..2), `enabled`, `priority`
- `missingItem` / `allReady` / `doorWarning`: `motion`(`pointing|nodding|shaking`), `intensity`, `speed`, `durationMs`, `repeat`, `repeatIntervalMs`, LED 패턴
- `calibration.pan.{rest, perSwitch[3]}`, `calibration.tilt.{rest, down}`: 받침판 3칸을 바라보는 pan 각도와 끄덕임 각도. **실물 보정값이 들어가는 자리.**
- `timing.presenceTimeoutMs` 등
- `idle.ledBrightness`

물리 의미(설계서 §3.0, 절대 규칙): **받침판 스위치 눌림(LOW) = 물건이 아직 자리에 있음 = `remaining`(안 챙김). 풀림(HIGH) = 집어 갔음 = `taken`.**

## 3. 웹 → 램프 연결은 이렇게 동작한다 (이미 완성)

`apps/web/src/lib/transport/DeviceTransport.ts`가 계약이고, 구현은 두 개:
- `WebSerialTransport.ts`: 실제 USB. 포트 열기 → `evt:boot` 수신 또는 2.5 s 대기 → `ping` → 명령/응답(응답 대기 3 s). ESP32 DevKit은 포트를 열면 DTR로 **자동 리셋**된다.
- `MockTransport.ts`: USB 없이 전체 UI 흐름을 돌리는 가짜 장치. `apps/web/.env.local`에 `NEXT_PUBLIC_DEFAULT_TRANSPORT=mock`을 두면 `/apply`가 이걸 쓴다. **펌웨어가 내야 하는 응답·이벤트의 정답지**로 읽으면 된다.

`/apply` 5단계(`apps/web/src/features/apply/hooks/useDevice.ts`): 연결(`connect`) → 인식(`ping`의 `fw`, `schemaVersion`) → 센서·동작 점검(`getSensors` + `evt:sensors` 실시간, `test` 모션 재생) → 전송(`setConfig`, `persisted` 확인) → 완료. 소유자 로그인이 있어야 `/apply`에 들어간다(`.env.local`의 `OWNER_PASSWORD_HASH`, `AUTH_COOKIE_SECRET`; 생성법은 `.env.example`).

## 4. 시리얼 프로토콜 (설계서 §4.2, 115200 8N1, 한 줄 = JSON 하나)

웹 → 램프:

| cmd | payload | 기대 응답 | 펌웨어 상태 |
|-----|---------|-----------|-------------|
| `ping` | — | `{"ok":true,"cmd":"ping","fw":"0.1.0","schemaVersion":1}` | 완료 |
| `setConfig` | `{"config": LampConfig}` | `{"ok":true,"cmd":"setConfig","persisted":true}` / 저장 실패 `persisted:false,"warning":"nvs_save_failed"` / 검증 실패 `{"ok":false,...,"error":"..."}` | 완료 |
| `getConfig` | — | `{"ok":true,"cmd":"getConfig","config":{...}}` | 완료 |
| `test` | `{"motion":"nodding","intensity":"medium","repeat":2}` | 즉시 1회 재생, `{"ok":true,"cmd":"test"}` | **미구현** |
| `setServo` | `{"pan":90,"tilt":60}` | 직접 구동(보정용), `{"ok":true}` | **미구현** |
| `mock` | `{"pir":true,"remaining":[false,true,false],"door":false}` | mock 모드에서 센서 대체 | **미구현** |
| `mode` | `{"mode":"live"\|"mock"}` | 센서 소스 전환 | **미구현** |
| `arm` | `{"armed":true\|false}` | false면 센서는 읽되 상태 전이 정지(시연용) | **미구현** |
| `getSensors` | — | `{"ok":true,"cmd":"getSensors","pir":false,"remaining":[true,true,true],"door":false,"state":"IDLE"}` (아직 못 읽은 값은 `null`) | **미구현** |

램프 → 웹(비요청 이벤트):
```json
{"evt":"boot","fw":"0.1.0","configLoaded":true}                                   // 완료
{"evt":"log","level":"warn","msg":"nvs_load_failed_using_defaults"}              // 완료
{"evt":"state","state":"MISSING","remaining":["keys"],"tMs":123456}             // 미구현: 상태 전이마다
{"evt":"sensors","pir":true,"remaining":[false,true,true],"door":false,"tMs":1} // 미구현: 디바운스 후 입력이 바뀔 때마다
{"evt":"keyframe","tMs":123480,"pan":120,"tilt":55,"led":80}                     // 미구현: mock 모드에서만, 벡터 비교용
```

공통 규칙: 파싱 실패 `{"ok":false,"error":"parse"}`, 모르는 명령 `{"ok":false,"cmd":"<cmd>","error":"unknown cmd"}`, 4096 B 넘는 줄은 버리고 `log` 경고. `{`로 시작하지 않는 줄은 부팅 ROM 로그이므로 웹이 무시한다.

## 5. 남은 펌웨어 작업 (실물 없이 가능한 순서)

설계서 §7과 `docs/superpowers/plans/README.md`의 "Plan 4 — Firmware" 항목이 이 범위다. 아직 계획 문서가 없으니 착수 시 `docs/superpowers/plans/2026-12-xx-lamp-firmware.md`로 먼저 쓴다(TDD, 테스트 먼저).

1. **상태 머신 이식** `src/logic/StateMachine.{h,cpp}`
   원본: `packages/behavior-engine/src/stateMachine.ts`. 상태 `IDLE → CHECKING → ALL_READY | MISSING → (DOOR_WARNING 선점) → IDLE`. 입력은 `pir`, `remaining[3]`, `door`, 현재 시각. 출력은 상태 전이와 "지금 시작할 알림(어느 물건, 어떤 모션)".
2. **모션 플레이어 이식** `src/logic/MotionPlayer.{h,cpp}`
   원본: `packages/behavior-engine/src/motion.ts`. 틱(20 ms)마다 `{pan, tilt, led, oledText}` 키프레임을 낸다. `vectors/README.md`의 규칙 4가지(IDLE 복귀 400 ms, 완전 사이클, 선점 시 자세 연속, 부분 집음 gaze 갱신)를 그대로 지킨다.
3. **골든 벡터 native 테스트** `test/test_engine/`
   `packages/lamp-schema/vectors/*.json` 13개를 읽어 같은 `config`·`scenario`를 주입하고 `expected.stateTransitions`(±40 ms)와 `expected.keyframes`(pan/tilt ±2°, led·oledText 정확히)를 비교한다. `pio test -e native`로 PC에서 돈다. **이게 "시뮬레이션과 실물이 같다"의 증거다.** `platformio.ini`의 `build_src_filter`에 `+<logic/>`를 추가해야 한다.
4. **센서 추상화** `src/hal/Sensors.{h,cpp}`
   `live`(GPIO 읽기 + 디바운스 20~50 ms)와 `mock`(`mock` 명령값) 두 소스. 값이 바뀌면 `evt:sensors`를 낸다. 핀과 극성은 `hardware/wiring.md`(§6 표) 기준. 아직 못 읽었으면 `null`.
5. **구동기** `src/hal/Actuators.{h,cpp}`
   ESP32Servo(pan GPIO 18, tilt GPIO 19, `attach` 직후 rest 각도), FastLED WS2812(GPIO 23, 12구, `led` 0..100 → 밝기), Adafruit_SSD1306(I2C 0x3C, `oledText` ASCII). ESP32Servo와 LEDC를 함께 쓰면 `ESP32PWM::allocateTimer()`로 타이머를 나눈다. `delay()` 금지, 모두 틱 기반.
6. **프로토콜 나머지 명령** `src/comm/SerialProtocol.cpp`
   표의 미구현 6개 명령과 이벤트 3개. `armed=false`면 상태 전이를 멈춘다. `keyframe` 이벤트는 mock 모드에서만 보낸다(시리얼 대역폭).
7. **`main.cpp`의 `onTick()`**: `Sensors.read → StateMachine.tick → MotionPlayer.tick → Actuators.apply`, 전이 시 `evt:state`.
8. `FULL=1 tools/check.sh`로 ESP32 컴파일까지 확인하고 PR. `LAMP_FW_VERSION`은 동작이 들어가면 `0.2.0`으로 올리고 웹의 인식 단계 표시만 확인한다(웹은 버전 문자열을 검사하지 않는다).

웹 쪽에서 같이 볼 것: `apps/web/src/lib/transport/MockTransport.ts`가 응답 형식의 정답, `apps/web/test/applySteps.test.tsx`·`useDevice.test.ts`가 웹이 기대하는 순서.

## 6. 실물이 있어야 하는 것 (현장 30분 체크리스트)

**확정된 부품(2026-12-12, 기준은 `hardware/wiring.md` 첫 절)**: 아두이노 우노 R3, 마이크로 서보 4개(머리 좌우 1, 팔 높이 2, 1개 역할 미확인), 레버 마이크로 스위치 3, PIR, A 접점 자석 도어 센서, 0.96" I²C OLED, 꼬마전구 + PWM MOSFET 모듈, USB-A → DC 배럴 5 V 전원. **문서·펌웨어의 ESP32 전제는 폐기**됐고 우노 핀맵 제안이 wiring.md에 있다.

우노라서 바뀌는 설계(설계서 §6.1 개정 참고):
- 우노 SRAM 2 KB → `setConfig` 한 줄(≈1.5 KB)을 통째로 못 받는다. 프로토콜에 **분할 전송**을 추가하고 웹 `WebSerialTransport`와 펌웨어를 함께 바꾼다. 저장은 NVS 대신 EEPROM(1 KB) 이진 구조체. §5의 작업 순서 1~3(상태 머신·모션·골든 벡터 테스트)은 보드와 무관하니 그대로 먼저 한다.
- 서보 4개 → `calibration` 축 확장(스키마 변경 절차 §2). 끄덕임은 높이 서보 2개 동시 상하.
- 조명은 MOSFET PWM 밝기만(`led.brightness`/`pattern` 그대로, 색 없음). OLED는 U8x8(글자 전용).
- `platformio.ini`에 `env:uno` 추가, `Preferences`(NVS)·`Serial.setRxBufferSize` 같은 ESP32 전용 코드는 추상화.

**아직 못 받은 것 두 가지**: 서보 4번의 역할, 배선 사진. 서보 역할이 나와야 스키마의 축 구성을 정할 수 있다.

현장 보정(코드 수정 없이 `/customize`의 보정 항목과 `setServo`로 한다):
- pan: 받침판 0/1/2를 정면으로 보는 각도 → `calibration.pan.perSwitch`, 쉬는 각도 → `pan.rest`
- tilt: 쉬는 각도 `tilt.rest`, 내려다보는 각도 `tilt.down`
- PIR 지연 노브 최소, 감도 확인. 리드 스위치: 문 닫힘 LOW, 열림 HIGH 확인.
- 전원: 서보는 별도 5 V 3 A, ESP32와 GND 공통, 서보 레일에 470 µF.
- 시연 순서: `/apply`로 전송(램프가 리셋됨) → `arm` → 사람이 접근. 조작자가 PIR 범위 안에 있으면 `arm:false`로 멈춰 둔다.

## 7. 알아둘 것 (함정)

- **스키마 변경은 세 군데 동시**: `@lamp/schema` → `pnpm gen` → `LampConfig.h`. 벡터 재생성 없이 스키마를 바꾸지 않는다.
- 웹 스토어는 새로고침하면 전부 초기화된다(2026-12-12 결정, 공개 데모용). `localStorage`로 되돌리지 않는다.
- LLM 키는 서버 전용이고 `.env.local`에만 둔다. 운영(Vercel)에는 Gemini 키가 들어가 있으니 **발표 후 키를 재발급**한다.
- 시뮬레이션 3D는 `lamp.glb`(방·받침판·문·사람) + `lamp-arm.glb`(램프 본체)를 `composeLampScene()`으로 합친다. 램프 모델만 바꿀 때는 `lamp-arm.glb`만 교체한다(설계서 §5.6).
- OLED 문자열은 ASCII만(기본 폰트에 한글 없음).
- 커밋은 Conventional Commits(`feat(fw): ...`). `main`은 항상 `tools/check.sh`를 통과해야 한다.

## 8. 연락과 결정 이력

- 원본 저장소 소유자: oon-jung. 이 복사본은 인수인계용이며 원본과 자동으로 동기화되지 않는다.
- 결정 이력은 설계서 상단 변경 기록과 `docs/superpowers/plans/README.md`에 있다. 하드웨어 사양(§6의 1~4)이 확정되면 이 문서와 `hardware/wiring.md`를 먼저 고치고 시작한다.
