---
matchRateOverall: 68
matchRateFoundation: 92
---

# departure-assistant-lamp 분석 보고서 (Gap Analysis)

> **분석 유형**: 설계-구현 Gap 분석 (PDCA Check)
>
> **프로젝트**: 출발 도우미 램프 (Team 전류애)
> **버전**: 설계서 0.2 / 펌웨어 0.1.0 / web 0.1.0
> **분석자**: gap-detector (Claude)
> **날짜**: 2026-11-10
> **기준 커밋**: `master` 7d0b6d8
> **설계서**: [departure-assistant-lamp.design.md](../02-design/features/departure-assistant-lamp.design.md)
> **기획서(참고)**: [departure-assistant-lamp.plan.md](../01-plan/features/departure-assistant-lamp.plan.md)
> **구현 범위 정의**: [2026-11-09-lamp-foundation.md](../superpowers/plans/2026-11-09-lamp-foundation.md) (Task 1–9, 후속 Plan 2–4)

---

## 1. 분석 개요

### 1.1 목적

Foundation 계획(Task 1–9)을 마친 시점에서 설계서의 모든 요구 항목을 구현과 대조한다. 확인한 내용은 세 가지다.
- 어떤 항목이 구현되었는가
- 어떤 항목이 후속 Plan 2–4로 의도적으로 연기되었는가
- 연기 표시도 없이 빠진 진짜 gap은 무엇인가

구현이 설계보다 먼저 결정한 사항이 설계서 본문에 반영되었는지도 점검한다.

### 1.2 범위

- **설계서**: `docs/02-design/features/departure-assistant-lamp.design.md` (§1–§13 전체)
- **구현 경로**: `packages/lamp-schema`, `packages/behavior-engine`, `apps/web`, `firmware/lamp-esp32`, `hardware/`, `tools/check.sh`, `.github/workflows/ci.yml`, `eslint.config.mjs`, `CLAUDE.md` 계층
- **Foundation 범위**: Foundation 계획 헤더(Goal, Architecture)와 Task 1–9 제목, "Follow-on plans" 표(Plan 2 web-app = 트랙 A, Plan 3 simulation = 트랙 B, Plan 4 firmware = 트랙 C)

### 1.3 분류 기준

| 기호 | 의미 | 점수 |
|------|------|:----:|
| ✅ | 구현됨 (파일:라인 근거) | 1 |
| ⚠️ | 부분 구현, 또는 설계와 다르게 구현됨 | 0.5 |
| ⏭️ | 후속 계획으로 의도적 연기 (web-app / simulation / firmware 표기) | 0 |
| ❌ | 설계에 있으나 구현도, 연기 표시도 없음 (진짜 gap) | 0 |

다음 항목은 분모에서 뺐다.
- 설계서가 Stretch·선택·조건부로 표시한 항목: `HttpTransport`, 웹 실물 상태 미러링, E2E Playwright, 배포 시 rate limit, U8g2 한글 OLED
- 미결 질문 Q1, Q2
- §13 체크리스트(메타 항목)

---

## 2. Gap 분석 (설계 vs 구현)

### 2.1 §1–§2 아키텍처·원칙

| ID | 설계 요구 | 상태 | 근거 / 비고 |
|----|-----------|:----:|-------------|
| A1 | 모노레포: apps/web, packages ×2, firmware, hardware, tools | ✅ | `pnpm-workspace.yaml`, 디렉터리 구조 |
| A2 | 스키마 먼저, 스키마 변경은 PR + 전원 리뷰 (§1.2) | ✅ | 루트 `CLAUDE.md` "계약 우선 규칙", `packages/CLAUDE.md` |
| A3 | 시간·각도 상수 하드코딩 금지, 상수 테이블 사용 (§1.2, §3.3) | ✅ | `packages/lamp-schema/src/constants.ts:1-23` `MOTION_CONSTANTS`, `INTENSITY_SCALE` |
| A4 | `MOTION_CONSTANTS`를 C++에도 같은 이름으로 둠 | ⏭️ firmware | Plan 4 "MotionPlayer (port of Task 4 with `MOTION_CONSTANTS`)". 현재 `main.cpp:10`의 `kTickMs = 20`은 로컬 상수 |
| A5 | Zustand store가 `config: LampConfig`를 가짐 | ✅ | `apps/web/src/store/useLampStore.ts:5-26` |
| A6 | store의 `chat`, `device` 슬라이스 (§2.1) | ⏭️ web-app | 현재는 `config`만 있음. Plan 2 표가 `useLampStore`를 넘겨받지만 chat/device 슬라이스는 명시하지 않음 |
| A7 | 의존: web → schema, engine / engine → schema | ✅ | `apps/web/package.json:13-14`, `behavior-engine/src/*.ts`가 `@lamp/schema`를 import |
| A8 | 펌웨어는 코드 의존 없이 JSON Schema + 벡터로 수동 동기화 | ✅ | `lamp-schema/scripts/gen-json-schema.ts:16-18`이 펌웨어 fixture를 생성하고 `test_config.cpp:141-151`이 DEFAULT 일치를 검증 |
| A9 | `/api/plan`이 `@anthropic-ai/sdk`에 의존 | ⏭️ web-app | `apps/web/package.json`에 아직 없음. 스텁 라우트 |

### 2.2 §3.0–§3.2 데이터 모델

| ID | 필드 / 요구 | 설계 | 구현 | 상태 |
|----|-------------|------|------|:----:|
| B1 | 물리 의미: 눌림 = remaining | §3.0 | `behavior-engine/src/types.ts:5`, `stateMachine.ts:9-18` | ✅ |
| B2 | `ItemId` 5종 | enum | `config.ts:3` | ✅ |
| B3 | `label` | "언어 자유", 길이 제한 없음 | `min(1).max(12)` (`config.ts:15-16`), 펌웨어 버퍼 40 B (`LampConfig.h:7`) | ⚠️ 제약 추가 |
| B4 | `oledLabel` ASCII 1..10 | regex | `config.ts:17`, 펌웨어 `ConfigStore.cpp:163` | ✅ |
| B5 | `enabled=false`면 스위치 무시 | §3.1 | `stateMachine.ts:15`, 테스트 `ignores_disabled_slots` | ✅ |
| B6 | `switchIndex` 0..2, 중복 불가 | §3.1 | `config.ts:46-58`, 펌웨어 `ConfigStore.cpp:167-169` | ✅ |
| B7 | MotionType / Intensity / LedPattern | enum | `config.ts:4-6` | ✅ |
| B8 | `repeat` 1..5 | §3.1 | `config.ts:27` | ✅ |
| B9 | `durationMs` 500..10000 | §3.1 | 여기에 `.multipleOf(20)` 추가 (`config.ts:28`, `ConfigStore.cpp:105-111`) | ⚠️ 제약 추가 |
| B10 | `led.brightness` 0..100, `pattern`, `showReasonOnOled` | §3.1 | `config.ts:29-35` | ✅ |
| B11 | `name` | 길이 제한 없음 | `min(1).max(20)` (`config.ts:44-45`) | ⚠️ 제약 추가 |
| B12 | `items` 길이 1..3, 우선순위 순 | §3.1 | `config.ts:46`, `stateMachine.ts:14` | ✅ |
| B13 | behaviors 3종과 기본 모션(pointing / nodding / shaking) | §3.1 | `defaults.ts:11-36` | ✅ |
| B14 | timing 기본값 200 / 15000 / 20000 / 3000 | §3.1 | `defaults.ts:37-42` | ✅ |
| B15 | timing 범위 | `checkDelayMs` 0..3000만 명시 | `repeatIntervalMs` 1000..120000, `presenceTimeoutMs` 1000..300000, `pirCooldownMs` 0..60000, 모두 20의 배수 (`config.ts:66-73`) | ⚠️ 제약 추가 |
| B16 | `idle.ledBrightness` 기본 30 | §3.1 | `defaults.ts:43` | ✅ |
| B17 | calibration pan(rest, user, slots[3]), tilt(rest, down), 0..180 | §3.1 | `config.ts:39,75-82` | ✅ |
| B18 | `LampPlanInput`는 calibration 제외 | §3.1 | `config.ts:86-89`. 생성된 `lamp-plan-input.schema.json`에서 `calibration` 0건 확인 | ✅ |
| B19 | 서버가 `currentConfig.calibration ?? DEFAULT`로 병합 | §3.1 | `defaults.ts:50-56` `mergePlanIntoConfig` | ✅ |
| B20 | `DEFAULT_CONFIG` = 펌웨어 초기값 | §3.1 | `defaults.ts:3-48` ↔ `ConfigStore.cpp:4-39`, `test_default_matches_fixture` | ✅ |
| B21 | JSON Schema 자동 생성 | §3.1 | `gen-json-schema.ts:11-13`, `test/generated.test.ts` | ✅ |
| B22 | `ScenarioEvent` / `Scenario` 타입 | §3.2 | `scenario.ts:3-27` | ✅ |
| B23 | 프리셋 5종 | 이벤트 표 | 5종 모두 있음(`scenario.ts:37-81`). 단 `ALL_PACKED`에 설계에 없는 `pir off @3000` 추가(`:50-51`), 표에 없는 `endMs` 값 확정(`scenario.test.ts:27-34`) | ⚠️ 상이 |
| (추가) | `PRESENCE_TIMEOUT_MID_MOTION` 시나리오 | §3.2 표에 없음(§11.1 D1에만 언급) | `scenario.ts:82-93` | 설계 X, 구현 O |

### 2.3 §3.3 BehaviorTimeline 규칙

| ID | 설계 요구 | 상태 | 근거 / 비고 |
|----|-----------|:----:|-------------|
| C1 | `Keyframe { tMs, pan, tilt, led, oledText }`, led는 0..100 정수 | ✅ | `types.ts:22-28`, `motion.ts:108-114` |
| C2 | 20 ms 틱 | ✅ | `constants.ts:2`, `timeline.ts:32-34` |
| C3 | Intensity 배율표 | ✅ | `constants.ts:19-23` (0.6/0.8/0.7, 1/1/1, 1.4/1.3/1.0) |
| C4 | 진폭 배율은 진동에만, 타겟 각도에는 미적용 | ✅ | `gaze.ts:12-21`은 배율 없음. `motion.ts:39`는 진동에만 적용 |
| C5 | 시선 타겟 표 (3B slots/down, 3A user/rest, 4 slots/down) | ✅ | `gaze.ts:18-20` |
| C6 | 400 ms ease-in-out으로 gaze 이동 후 본 동작 | ✅ | `motion.ts:11,92-96` |
| C7 | pointing: `repeat-1`회, 1000 ms 간격, tilt ±8° 두드림 200 ms | ⚠️ | `motion.ts:57-65`. 두드림이 ±가 아니라 `+tapDeg·amp·sign` 한 방향 반사인파. 간격은 `/speed`로 스케일 |
| C8 | nodding: 20°·sign(down−rest), 600 ms/사이클 | ✅ | `motion.ts:42-47,82` |
| C9 | shaking: ±25°, 반사이클 250 ms | ✅ | `motion.ts:48-56`. 사인파이므로 gaze에서 시작해 +A, −A를 거쳐 gaze로 끝남(위상은 설계서에 미기재) |
| C10 | none: gaze만 유지, LED·OLED만 변화 | ✅ | `motion.ts:66-67` |
| C11 | 남은 시간 홀드, 완전한 사이클 단위 절단 (결정 D2) | ✅ | `motion.ts:22-30` `wholeCycles()` |
| C12 | return: 400 ms 동안 rest, `idle.ledBrightness` | ✅ | `motion.ts:102-106` (ease-in-out 사용) |
| C13 | OLED는 IDLE/ALL_READY 진입 때만 클리어, MISSING 중 목록 유지 | ✅ | `timeline.ts:85,93-96` |
| C14 | LED steady / pulse 1.2 s(최소 20%) / blink 300·150 ms, 변화는 t=0부터 | ✅ | `led.ts:6-22`, `motion.ts:96` |
| C15 | OLED 텍스트 "Missing:" + oledLabel, 3A는 "All set!" | ✅ | `gaze.ts:23-36`. 3A도 `allReady.showReasonOnOled`에 따라 표시 여부가 갈림(설계 미기재) |
| C16 | remaining이 여럿이면 gaze는 1순위, OLED는 전부, 재알림마다 순환 | ✅ | `stateMachine.ts:87,128-131`, 테스트 `gaze rotation continues...` |
| C17 | 새 알림이 실행 중 모션을 선점할 때의 시작 자세 | ⚠️ | 설계는 "먼저 400 ms 동안 gaze로 이동"과 "항상 안전 상태"(§1.2)만 말하고 시작 자세는 정하지 않음. 엔진은 rest에서 시작(`motion.ts:94-95`)하므로 선점 시점에 한 틱 만에 20° 점프가 생김. 근거: `DOOR_OPEN_WARNING__pointing.json` 3500→4000 tilt 110→90, `PICKUP_DURING_ALERT__default.json` 2000→2500 tilt 110→90. 테스트도 이 동작을 고정함(`timeline.test.ts:69-70`, 3980 tilt 110 → 4000 tilt 90) |
| C18 | 벡터 경로와 형식 `{config, scenario, expected}` | ✅ | `lamp-schema/vectors/*.json`. 구현에는 `id`, `tolerance`, `stateTransitions[].remaining`이 더 있음(`timeline.ts:14-23`) |
| C19 | 1차 9개(3 모션 × 3 시나리오) + 테스트용 2종 | ✅ | 12개 = 9 + 2 + `PRESENCE_TIMEOUT_MID_MOTION` (`gen-vectors.ts:37-47`, `vectors.test.ts:22`) |
| C20 | 펌웨어가 mock 모드에서 `evt:state`/`evt:keyframe`을 내보내 벡터와 비교 | ⏭️ firmware | Plan 4 (`tools/hil-check.ts`) |

### 2.4 §3.4 펌웨어 상태 머신 (현재는 엔진 구현이 기준)

| ID | 설계 요구 | 상태 | 근거 / 비고 |
|----|-----------|:----:|-------------|
| S1 | IDLE → CHECKING: PIR 상승, 쿨다운 밖 | ✅ | `stateMachine.ts:73-79` |
| S2 | CHECKING: `checkDelayMs` 후 ALL_READY 또는 MISSING | ✅ | `stateMachine.ts:80-91` |
| S3 | ALL_READY는 1회성, 동작 종료 후 IDLE | ✅ | `stateMachine.ts:92-96` |
| S4 | MISSING 재알림은 "마지막 알림 시작 + `repeatIntervalMs`" | ⚠️ | `stateMachine.ts:124-127`은 `max(repeatIntervalMs, behaviorTotalMs)`. 계획 Review Focus 4로 의도된 확장이며 설계서 본문에는 없음 |
| S5 | presenceTimeout 지나면 IDLE, 동작 절단 + 400 ms 복귀 (결정 D1) | ✅ | `stateMachine.ts:110-113`, `timeline.ts:60-72`, `motion.ts:125-140` |
| S6 | PIR 자체 홀드 최소, 리피트 트리거 모드(H) | ⚠️ | `hardware/wiring.md:12`에는 "센서 자체 지연 최소"만 있고 H 모드(점퍼) 설정은 없음 |
| S7 | 알림 중 물건을 집어 remaining 0이 되면 ALL_READY → IDLE | ✅ | `stateMachine.ts:114-118`, `PICKUP_DURING_ALERT` |
| S8 | 알림 중 물건을 집었는데 remaining이 남으면 알림을 이어가되 **gaze 대상 갱신** | ❌ | `stateMachine.ts:119-122`는 상태 이벤트만 내고 alert를 내지 않으므로 gaze가 집어 간 물건의 자리에 머문다. OLED 목록만 바뀜(`timeline.ts:85`). 이 경우를 다루는 테스트·시나리오·벡터 없음 |
| S9 | 알림 중 다시 내려놓으면 remaining에 추가만, 전이 없음 | ✅ | `stateMachine.ts:119-122` |
| S10 | reed open 선점 (IDLE 포함), remaining 0이면 무시 | ✅ | `stateMachine.ts:66-70`, 테스트 `door_in_idle_with_remaining_warns`, `door_with_nothing_remaining_ignored` |
| S11 | DOOR_WARNING은 1회 끝까지 재생 후 IDLE | ✅ | `stateMachine.ts:97-101` (Q1은 미결) |
| S12 | 접점 입력 30 ms 디바운스 | ⏭️ firmware | 상수만 있음(`constants.ts:16`). 구현은 Plan 4 `Sensors` |
| S13 | PIR 쿨다운은 IDLE에서만 | ✅ | `stateMachine.ts:74-77`, 테스트 `pir cooldown` |
| S14 | `armed=false`면 센서는 읽되 전이 없음 | ✅ | `stateMachine.ts:57-60`, 테스트 `disarmed machine` |

### 2.5 §4 인터페이스

#### 2.5.1 웹 API

| 설계 | 구현 | 상태 | 비고 |
|------|------|:----:|------|
| E1 `POST /api/plan` + 요청 검증 | `apps/web/src/app/api/plan/route.ts:4-14`, `lib/planRequest.ts:4-9` | ✅ | |
| E2 응답 `{assistantMessage, config, configChanged}` | `route.ts:17-22`, `planRequest.ts:11-15` | ✅ | |
| E3 Claude Messages API tool use (`propose_lamp_plan`) + 한국어 시스템 프롬프트 | 스텁 (`route.ts:15-16`) | ⏭️ web-app | Plan 2 |
| E4 도구 스키마에 calibration 없음 | `lamp-plan-input.schema.json` | ✅ | |
| E5 tool 입력 검증 → 병합 → 전체 재검증 | `mergePlanIntoConfig`의 `LampConfigSchema.parse` | ✅ | 스텁 경로에서만 확인 |
| E6 검증 실패 시 1회 재시도, 그래도 실패면 DEFAULT + 안내 | 없음 | ⏭️ web-app | Plan 2 표에 명시 안 됨 |
| E7 `ANTHROPIC_API_KEY` 서버 전용 | `apps/web/.env.example:2` | ✅ | `NEXT_PUBLIC_` 아님 |
| E8 400 입력 스키마 위반 | `route.ts:9,13`, `planRoute.test.ts:17-25` | ✅ | |
| E9 502(폴백 config 포함), 500 | 없음 | ⏭️ web-app | Plan 2 표에 명시 안 됨 |

#### 2.5.2 디바이스 프로토콜 (§4.2)

| 설계 | 구현 | 상태 |
|------|------|:----:|
| E10 NDJSON, 115200 | `SerialProtocol.cpp:73,79-101` | ✅ |
| E11 `ping` → fw, schemaVersion | `SerialProtocol.cpp:40-41` | ✅ |
| E12 `setConfig` 성공/실패 응답 | `SerialProtocol.cpp:42-58` (`persisted`, `warning` 필드 추가) | ✅ |
| E13 `getConfig` | `SerialProtocol.cpp:59-62` | ✅ |
| E14 `test` | 없음 | ⏭️ firmware |
| E15 `setServo` | 없음 | ⏭️ firmware |
| E16 `mock` | 없음 | ⏭️ firmware |
| E17 `mode` | 없음 | ⏭️ firmware |
| E18 `arm` | 없음 (엔진의 `setArmed`만 있음) | ⏭️ firmware |
| E19 `evt:boot` (`configLoaded`) | `SerialProtocol.cpp:69-77` | ✅ |
| E20 `evt:state` | 없음 | ⏭️ firmware |
| E21 `evt:keyframe` | 없음 | ⏭️ firmware |
| E22 `evt:log` | `SerialProtocol.cpp:7-14` | ✅ |
| E23 `setRxBufferSize(4096)`를 `begin()` 전에, 매 `loop()` 읽기 | `SerialProtocol.cpp:70-73`, `main.cpp:28` | ✅ |
| E24 ArduinoJson 7 `JsonDocument`만 사용 | `SerialProtocol.cpp:8,23,34`, `ConfigStore.cpp:258` | ✅ |
| E25 서보 `attach` 직후 rest | 없음 | ⏭️ firmware |
| E26 웹에서 non-JSON 라인 무시, `evt:boot` 또는 2.5 s 대기 후 `ping` | 없음 (펌웨어 쪽 non-JSON 무시는 `SerialProtocol.cpp:33`에 있음) | ⏭️ web-app |

#### 2.5.3 DeviceTransport (§4.3)

| 설계 | 상태 | 비고 |
|------|:----:|------|
| E27 `DeviceTransport` 인터페이스 + `WebSerialTransport`, 3 s 타임아웃 | ⏭️ web-app | `src/lib/transport` 미생성 |
| E28 Web Serial 미지원 브라우저면 Apply에 안내 | ⏭️ web-app | Plan 2 표에 명시 안 됨 |
| (제외) `HttpTransport` | Stretch | 분모 제외 |

### 2.6 §5 UI/UX — 컴포넌트

| ID | 설계 컴포넌트 / 요구 | 구현 | 상태 |
|----|----------------------|------|:----:|
| U1 | 라우트 `/chat` `/customize` `/simulate` `/apply` | `apps/web/src/app/{chat,customize,simulate,apply}/page.tsx` | ✅ |
| U2 | 상단 7단계 스테퍼 고정 | `components/Stepper.tsx:3-11`, `PageShell.tsx:8` | ✅ |
| U3 | store `localStorage` 자동 저장 (FR-12) | `useLampStore.ts:20-24` (`persist`, `lamp-config-v1`) | ✅ |
| U4 | `ChatPanel`, `PlanCard` | 없음 (`chat/page.tsx` 안내문) | ⏭️ web-app |
| U5 | `PriorityList` (dnd-kit) | 없음 | ⏭️ web-app |
| U6 | `BehaviorPicker` | 없음 | ⏭️ web-app |
| U7 | `TimingPanel`, `CalibrationPanel` (+ UI 클램프) | 없음 | ⏭️ web-app |
| U8 | `LampScene`, `LampModel` | 없음 | ⏭️ simulation |
| U9 | `TimelinePlayer` | 없음 | ⏭️ simulation |
| U10 | `ScenarioPicker` | 없음 | ⏭️ simulation |
| U11 | `ApplyPanel`, `DeviceStatus` | 없음 | ⏭️ web-app |
| U12 | 라벤더(#6C63FF 계열) 포인트 + 웜 화이트 배경 | `Stepper.tsx:25`는 amber 강조 | ⚠️ |
| U13 | 시뮬 조명을 LED에 연동, remaining 물건만 렌더 | 없음 | ⏭️ simulation |
| U14 | 한국어 UI, 기본 라벨 지갑/열쇠/우산 + ASCII OLED | `layout.tsx:23` `lang="ko"`, `defaults.ts:7-9` | ✅ |
| U15 | §5.5 시연 동선 (Apply → arm → 접근, PIR 차폐) | 문서·체크리스트 없음. 어느 후속 계획 표에도 없음 | ❌ |

### 2.7 §6 하드웨어

| ID | 설계 요구 | 근거 | 상태 |
|----|-----------|------|:----:|
| H1 | 핀맵 (18/19/32/33/25/27/26/21/22/23/4) | `hardware/wiring.md:7-18,37-50`, `firmware/CLAUDE.md` 핀맵 | ✅ |
| H2 | 피해야 할 핀, `ESP32PWM::allocateTimer()` | `wiring.md:18` | ✅ |
| H3 | 서보 외부 5 V ≥ 3 A, 470 µF, GND 공통 (§6.2, §9) | `wiring.md:22-27,53-69` | ✅ |
| H4 | 기구 개조 (PAN 베이스 MG996R, TILT 헤드 MG90S, 받침판, 리드) | `hardware/mechanics.md:5-11,39` | ✅ |
| H5 | 핀맵을 펌웨어 코드에 반영 | `main.cpp` `onTick` 비어 있음 | ⏭️ firmware |

### 2.8 §7 펌웨어 구조

| ID | 설계 파일 | 구현 | 상태 |
|----|-----------|------|:----:|
| F1 | `platformio.ini` esp32dev / arduino | `platformio.ini:1-11` (+ `native` 환경) | ✅ |
| F2 | `main.cpp` 20 ms 틱, 블로킹 없음 | `main.cpp:10-37` (고정 격자, 최대 5틱 따라잡기) | ✅ |
| F3 | `ConfigStore` NVS(Preferences) ↔ JSON | `ConfigStore.cpp:245-337` | ✅ |
| F4 | `LampConfig.h` 구조체 + DEFAULT | `LampConfig.h:5-41`, 정의는 `ConfigStore.cpp:4-39` | ✅ |
| F5 | `io/Sensors` | 없음 | ⏭️ firmware |
| F6 | `io/Actuators` | 없음 | ⏭️ firmware |
| F7 | `logic/StateMachine` | 없음 | ⏭️ firmware |
| F8 | `logic/MotionPlayer` | 없음 | ⏭️ firmware |
| F9 | `comm/SerialProtocol` | 뼈대(ping / setConfig / getConfig) | ✅ |
| F10 | `test/`: native 빌드로 MotionPlayer 벡터 비교 | 현재 native 테스트는 설정 계약 22건(`test_config.cpp:244-268`)뿐 | ⏭️ firmware |
| F11 | `README.md` | `firmware/lamp-esp32/README.md` | ✅ |
| F12 | 라이브러리 "버전 고정" | `platformio.ini:7-11`이 캐럿 범위(`^7.2`, `^3.0` 등)를 씀 | ⚠️ |

### 2.9 §8 에러 처리

| ID | 상황 | 구현 | 상태 |
|----|------|------|:----:|
| R1 | `setConfig` 3 s 무응답 → 재전송 1회 → 실패 표시, 재연결 버튼 | 없음 | ⏭️ web-app (Plan 2 표에는 "3 s timeout"만 있고 재전송은 없음) |
| R2 | 펌웨어 JSON 파싱 실패 → `{"ok":false,"error":"parse"}`, 기존 Config 유지 | 기존 Config 유지는 ✅ (`ConfigStore.cpp:247-254` 임시 구조체). 응답은 `{"ok":false,"error":"invalid JSON"}`이고 `cmd` 없음 (`SerialProtocol.cpp:35-37`) | ⚠️ |
| R3 | NVS 손상·빈 값 → DEFAULT 로드 + `evt:log warn` | `main.cpp:20-23`, `ConfigStore.cpp:317-325` | ✅ |
| R4 | 서보 각도 0..180 클램프 | 엔진 `motion.ts:13`, 테스트 `clamps_servo_angles`. 스키마 `config.ts:39` (UI 클램프는 U7) | ✅ |
| R5 | 브라운아웃 재부팅 시 IDLE 복귀 | 상태 머신 없음 | ⏭️ firmware |

§9 보안·안전: API 키 서버 전용은 E7, 서보 외부 전원은 H3과 같은 항목이라 중복 집계하지 않았다. rate limit은 "배포 시 🟦"라 분모에서 뺐다.

### 2.10 §10 테스트 계획

| ID | 종류 / 케이스 | 근거 | 상태 |
|----|---------------|------|:----:|
| T1 | Unit: schema 검증·기본값, 엔진 타임라인 (Vitest) | `lamp-schema/test/*.test.ts`, `behavior-engine/test/*.test.ts` | ✅ |
| T2 | Integration: `/api/plan` 모킹 응답 → 검증 → store | `apps/web/test/planRoute.test.ts`는 스텁 라우트 검증만 함. 모델 응답 모킹과 store 연결 없음 | ⚠️ |
| T3 | HIL `tools/hil-check.ts` | 없음 | ⏭️ firmware |
| T4 | 리허설 체크리스트 `docs/04-report/rehearsal.md` | 없음. 어느 후속 계획 표에도 없음 | ❌ |
| T5 | `ITEM_MISSING_KEYS` | `timeline.test.ts:18`, `stateMachine.test.ts:45` | ✅ |
| T6 | `DOOR_OPEN_WARNING` | `timeline.test.ts:28`, `stateMachine.test.ts:63` | ✅ |
| T7 | `ALL_PACKED` (user 방향 nodding ×2) | `stateMachine.test.ts:55`, `defaults.ts:20-27` | ✅ |
| T8 | `PICKUP_DURING_ALERT` | `stateMachine.test.ts:71`, `timeline.test.ts:75` | ✅ |
| T9 | `TWO_MISSING_REPEAT` | `stateMachine.test.ts:77` | ✅ |
| T10 | PIR 쿨다운 내 재트리거 무시, presenceTimeout 후 IDLE | `stateMachine.test.ts:132,151` | ✅ |
| T11 | 재부팅 후 Config 유지, `arm:false`에서 전이 없음 | arm은 엔진에서 ✅(`stateMachine.test.ts:165`). 재부팅 유지는 NVS 코드만 있고 검증이 없음(README:31 "HIL로 이월") | ⚠️ |

### 2.11 §11–§12 아키텍처·컨벤션 요구

| ID | 요구 | 근거 | 상태 |
|----|------|------|:----:|
| K1 | 레이어 배치 (Presentation / Application / Domain / Infrastructure) | `src/app/*`, `src/store/`, `packages/*`, `src/app/api/plan/route.ts` | ✅ |
| K2 | Domain에서 React / DOM / Node import 금지, 강제 수단 있음 | `eslint.config.mjs:4-21` (`packages/*/src/**/*.ts`) | ✅ |
| K3 | TS strict | `tsconfig.base.json:3`, `apps/web/tsconfig.json:7` | ✅ |
| K4 | ESLint + Prettier | ESLint는 ✅. Prettier는 `.prettierrc`(singleQuote)만 있고 `check.sh`·CI에서 강제하지 않음. `apps/web/src/app/layout.tsx:1-3`이 큰따옴표라 규칙 위반 | ⚠️ |
| K5 | 시간 `Ms`, 각도 `Deg` 접미사 | `constants.ts` (`nodDepthDeg`, `tapIntervalMs` …) | ✅ |
| K6 | C++: PascalCase 클래스, camelCase 함수, 블로킹 `delay()` 금지 | `main.cpp`, `SerialProtocol.cpp`에 `delay` 없음 | ✅ |
| K7 | Conventional Commits | 최근 커밋 `fix(fw)`, `fix(engine)`, `docs:`, `chore(web)` | ✅ |
| K8 | `NEXT_PUBLIC_DEFAULT_TRANSPORT=serial\|http` | `.env.example`에 없음 | ⏭️ web-app (Plan 2 표에 명시 안 됨) |

결정 D1·D2는 S5, C11에서 함께 집계했다.

### 2.12 일치율 요약

```
┌──────────────────────────────────────────────────────┐
│  전체 요구 항목: 150                                   │
├──────────────────────────────────────────────────────┤
│  ✅ 구현됨:            94                             │
│  ⚠️ 부분/상이:         15                             │
│  ⏭️ 의도적 연기:       38  (web-app 18 · simulation 4 · firmware 16) │
│  ❌ 진짜 gap:           3  (S8 · U15 · T4)             │
├──────────────────────────────────────────────────────┤
│  (a) 설계서 전체 대비:  (94 + 15×0.5) / 150 = 67.7% → 68% │
│  (b) Foundation 범위:   (94 + 15×0.5) / 110 = 92.3% → 92% │
│      분모 110 = ✅94 + ⚠️15 + ❌1(S8)                    │
│      (U15·T4는 Foundation 범위 밖이라 (b)에서 제외)       │
│  엄격 기준(⚠️=0): (a) 62.7%  (b) 85.5%                  │
└──────────────────────────────────────────────────────┘
```

| 절 | 항목 | ✅ | ⚠️ | ⏭️ | ❌ |
|----|:---:|:--:|:--:|:--:|:--:|
| §1–2 | 9 | 6 | 0 | 3 | 0 |
| §3.0–3.2 | 23 | 18 | 5 | 0 | 0 |
| §3.3 | 20 | 17 | 2 | 1 | 0 |
| §3.4 | 14 | 10 | 2 | 1 | 1 |
| §4 | 28 | 14 | 0 | 14 | 0 |
| §5 | 15 | 4 | 1 | 9 | 1 |
| §6 | 5 | 4 | 0 | 1 | 0 |
| §7 | 12 | 6 | 1 | 5 | 0 |
| §8 | 5 | 2 | 1 | 2 | 0 |
| §10 | 11 | 7 | 2 | 1 | 1 |
| §11–12 | 8 | 6 | 1 | 1 | 0 |
| **합계** | **150** | **94** | **15** | **38** | **3** |

---

## 3. 코드 품질 분석

### 3.1 주의가 필요한 동작

| 유형 | 파일 | 위치 | 설명 | 심각도 |
|------|------|------|------|:------:|
| 선점 시 자세 불연속 | `behavior-engine/src/motion.ts` | L92-96 | 모든 모션이 `restPose`에서 시작한다. 실행 중 모션을 선점하면(MISSING→DOOR_WARNING, MISSING→ALL_READY) 한 틱(20 ms)에 tilt가 110→90으로 점프한다. IDLE 진입(결정 D1)만 `buildReturnToRest`로 현재 프레임에서 이어 붙인다. 실물 서보는 순간 최대속도로 튀고 시뮬레이션에는 순간이동으로 보인다. 펌웨어 이식 전에 결정해야 한다 | 🔴 |
| 부분 집음 시 gaze 미갱신 | `behavior-engine/src/stateMachine.ts` | L119-122 | remaining 목록이 줄어도 alert를 다시 내지 않아, 램프가 이미 비어 있는 자리를 계속 바라본다 (S8) | 🔴 |
| 중복 벡터 | `behavior-engine/scripts/gen-vectors.ts` | L38-44 | `ALL_PACKED__{pointing,nodding,shaking}`은 `missingItem.motion`만 바꾸는데 ALL_PACKED에서는 missingItem 알림이 없다. 세 벡터가 config만 다르고 동작은 같아서 allReady 모션 변형을 검증하지 못한다 | 🟡 |
| 펌웨어 검증이 스키마보다 느슨함 | `firmware/lamp-esp32/src/config/ConfigStore.cpp` | L149, L161 | `name` 최소 0바이트(스키마는 1자 이상), `items[].id`는 enum 검사 없이 임의 문자열 1..11을 허용. 스키마가 거부하는 config를 펌웨어가 받음 | 🟡 |
| 파싱 에러 문자열 불일치 | `firmware/lamp-esp32/src/comm/SerialProtocol.cpp` | L35-37 | 설계는 `"parse"`, 구현은 `"invalid JSON"`이고 `cmd`도 없다. 웹이 에러 코드로 분기하면 깨짐 | 🟡 |
| 틱 상수 중복 | `firmware/lamp-esp32/src/main.cpp` | L10 | `kTickMs = 20`이 `MOTION_CONSTANTS.tickMs`와 따로 있음. C++ 상수 테이블이 생길 때(Plan 4) 통합 필요 | 🟢 |

### 3.2 보안

| 심각도 | 파일 | 위치 | 이슈 | 권고 |
|--------|------|------|------|------|
| 🟢 Info | `apps/web/.env.example` | L2 | `ANTHROPIC_API_KEY`가 비어 있고 서버 전용 이름이다. 문제 없음 | 유지 |
| 🟢 Info | `apps/web/src/app/api/plan/route.ts` | L13 | 400 응답에 zod `issues`를 그대로 노출한다. 로컬·팀 사용 전제에서는 문제 없음 | 배포 시 축약 검토 |

---

## 4. 성능 분석

해당 없음. 코드는 실행하지 않았고 측정값도 없다. 펌웨어 틱 지연 대책(고정 격자, 최대 5틱 따라잡기)은 `main.cpp:7-37`에 반영되어 있다.

---

## 5. 테스트 현황

### 5.1 테스트 파일

| 영역 | 파일 | 비고 |
|------|------|------|
| schema | `lamp-schema/test/config.test.ts`, `generated.test.ts`, `scenario.test.ts` | 생성물 드리프트 가드 포함 |
| engine | `behavior-engine/test/stateMachine.test.ts`, `motion.test.ts`, `led.test.ts`, `timeline.test.ts`, `vectors.test.ts` | Review Focus 1–5 테스트가 모두 있음 |
| web | `apps/web/test/planRoute.test.ts`, `useLampStore.test.ts` | 스텁 라우트, store |
| firmware | `firmware/lamp-esp32/test/test_config/test_config.cpp` | `RUN_TEST` 22건, 설정 계약만 |

라인 커버리지는 이번 분석에서 측정하지 않았다(읽기 전용, 실행 없음).

### 5.2 테스트가 비어 있는 영역

- 부분 집음 시 gaze 갱신 (S8): 시나리오, 테스트, 벡터 모두 없음
- 선점 시작 자세 (C17): 현재 테스트(`timeline.test.ts:69-70`)가 점프를 **정상 동작으로 고정**하고 있음
- 펌웨어 NVS 저장·재부팅 유지: HIL로 이월됨

---

## 6. 클린 아키텍처 준수

> 기준: 설계서 §11

### 6.1 레이어 의존 검증

| 레이어 | 기대 의존 | 실제 | 상태 |
|--------|-----------|------|:----:|
| Presentation (`src/app/*/page.tsx`, `src/components/*`) | Application, Domain | `customize/page.tsx` → `@/store/useLampStore`, `@/components/PageShell` | ✅ |
| Application (`src/store/`) | Domain, Infrastructure | `useLampStore.ts` → `@lamp/schema`, zustand | ✅ |
| Domain (`packages/*`) | 없음 | `behavior-engine` → `@lamp/schema`만. `node:fs`는 `scripts/`와 `test/`에만 있음(허용된 예외) | ✅ |
| Infrastructure (`api/plan/route.ts`) | Domain | `route.ts` → `@lamp/schema`, `@/lib/planRequest` | ✅ |

### 6.2 위반

위반은 없다. `src/lib/transport`와 `src/features/*`는 아직 없어 검증 대상이 아니다.

### 6.3 레이어 배정 확인

| 구성 요소 | 설계 레이어 | 실제 위치 | 상태 |
|-----------|-------------|-----------|:----:|
| `PageShell`, `Stepper` | (§11 표에 없음) | `src/components/` | ⚠️ 설계 표에 경로 추가 필요 |
| `PlanRequestSchema` / `PlanResponseSchema` | (§11 표에 없음) | `src/lib/planRequest.ts` | ⚠️ 설계 표에 경로 추가 필요 |
| `useLampStore` | Application | `src/store/useLampStore.ts` | ✅ |
| `/api/plan` | Infrastructure | `src/app/api/plan/route.ts` | ✅ |

### 6.4 아키텍처 점수

```
┌─────────────────────────────────────────────┐
│  Architecture Compliance: 95%                │
├─────────────────────────────────────────────┤
│  ✅ 레이어 배치 정확: 설계 표에 있는 경로 전부 │
│  ⚠️ 설계 표에 없는 경로: 2 (components, lib/planRequest) │
│  ❌ 의존 위반: 0                             │
└─────────────────────────────────────────────┘
```

---

## 7. 컨벤션 준수

> 기준: 설계서 §12, 루트 `CLAUDE.md`

### 7.1 이름 규칙

| 범주 | 규칙 | 확인 | 위반 |
|------|------|:----:|------|
| 컴포넌트 | PascalCase | `Stepper.tsx`, `PageShell.tsx` | 없음 |
| 훅 | `useXxx` | `useLampStore.ts` | 없음 |
| 상수 | UPPER_SNAKE | `MOTION_CONSTANTS`, `INTENSITY_SCALE`, `DEFAULT_CONFIG`, `SCENARIOS`, `SITUATIONS` | 없음 |
| 시간·각도 접미사 | `Ms` / `Deg` | `constants.ts`, `config.ts` | 없음 (calibration 필드는 설계대로 주석으로 각도 표기) |
| C++ | PascalCase 클래스·파일, camelCase 함수 | `ConfigStore`, `parseLampConfig`, `serialProtocolPoll` | 없음 |
| 폴더 | kebab-case | `lamp-schema`, `behavior-engine`, `lamp-esp32` | 없음 |

### 7.2 폴더 구조

| 기대 경로 (§11) | 존재 | 비고 |
|-----------------|:----:|------|
| `src/app/{chat,customize,simulate,apply}` | ✅ | |
| `src/features/*` | ⏭️ | Plan 2·3 |
| `src/store/` | ✅ | |
| `src/lib/transport/*` | ⏭️ | Plan 2 |
| `src/lib/anthropic.ts` | ⏭️ | Plan 2 |

### 7.3 포맷

| 파일 | 문제 | 위치 |
|------|------|------|
| `apps/web/src/app/layout.tsx` | `.prettierrc`가 `singleQuote: true`인데 큰따옴표 사용 (create-next-app 잔여) | L1-3, L7, L12 등 |
| `tools/check.sh`, `ci.yml` | `prettier --check` 단계가 없어 포맷 규칙이 강제되지 않음 | — |

### 7.4 환경변수

| 변수 | 규칙 | 실제 | 상태 |
|------|------|------|:----:|
| `ANTHROPIC_API_KEY` | 서버 전용 | `apps/web/.env.example:2` | ✅ |
| `NEXT_PUBLIC_DEFAULT_TRANSPORT` | `serial\|http` | 없음 | ⏭️ web-app |

### 7.5 컨벤션 점수

```
┌─────────────────────────────────────────────┐
│  Convention Compliance: 93%                  │
├─────────────────────────────────────────────┤
│  Naming:           100%                      │
│  Folder Structure: 100% (현 범위)            │
│  Format(Prettier):  80% (미강제, layout.tsx) │
│  Env Variables:     ✅ 현 범위 충족           │
│  Dependency Pinning: ⚠️ caret 범위 (F12)     │
└─────────────────────────────────────────────┘
```

---

## 8. 종합 점수

```
┌─────────────────────────────────────────────┐
│  Design Match (전체):        68              │
│  Design Match (Foundation):  92              │
│  Architecture:               95              │
│  Convention:                 93              │
│  Security:                   (이슈 없음)      │
│  Testing:                    (커버리지 미측정, │
│                               S8·C17 테스트 공백) │
└─────────────────────────────────────────────┘
```

판정
- **Foundation 범위**: 92%로 기준(90%) 이상이다. 다만 🔴 2건(S8, C17)이 엔진 규칙이므로 Plan 4가 펌웨어로 이식하기 전에 고쳐야 한다. 이식한 뒤에 바꾸면 TS와 C++ 양쪽을 다시 손봐야 한다.
- **설계서 전체**: 68%다. 낮은 원인은 대부분 의도적 연기(38건)이고, 진짜 gap은 3건이다.

---

## 9. 권장 조치

### 9.1 즉시 (Plan 4 착수 전)

| 우선순위 | 항목 | 파일 | 담당 트랙 |
|----------|------|------|-----------|
| 🔴 1 | S8: 부분 집음으로 remaining이 줄면 gaze 대상을 갱신. 현재 gaze 물건이 빠졌을 때 현재 모션 위에 새 gaze로 400 ms 재이동하는 등 규칙을 정하고, `PARTIAL_PICKUP_DURING_ALERT` 시나리오·테스트·벡터를 추가 | `stateMachine.ts:119-122`, `timeline.ts`, `scenario.ts` | B (엔진) |
| 🔴 2 | C17: 선점 시 시작 자세를 결정 D3로 정함. 권장은 `buildReturnToRest`처럼 선점 틱의 프레임에서 시작하는 것. 결정 후 `buildMotion`에 `from` 인자를 추가하고 `pnpm gen`, `timeline.test.ts:69-70` 기대값 갱신 | `motion.ts:71-117`, `timeline.ts:73-81` | B (엔진) + 팀 결정 |

### 9.2 단기 (1주)

| 우선순위 | 항목 | 파일 | 기대 효과 |
|----------|------|------|-----------|
| 🟡 1 | R2: 파싱 실패 응답을 설계에 맞춰 `{"ok":false,"error":"parse"}`로 바꾸거나 설계를 갱신하고, 요청에 `cmd`가 있으면 그대로 돌려줌 | `SerialProtocol.cpp:35-37` | 웹 에러 분기 안정화 |
| 🟡 2 | 펌웨어 검증을 스키마와 맞춤: `name` 최소 1, `items[].id` enum 검사 | `ConfigStore.cpp:149,161` | 계약 일치 |
| 🟡 3 | F12: `platformio.ini` 라이브러리를 정확한 버전으로 고정 | `platformio.ini:7-11,18` | 재현 가능한 빌드 |
| 🟡 4 | ALL_PACKED 벡터 3종이 `allReady.motion`을 바꾸도록 생성 규칙 수정 (설계 "3 모션 × 3 시나리오"의 의도 반영) | `gen-vectors.ts:38-44` | 실질 커버리지 증가 |

### 9.3 장기 (백로그)

| 항목 | 파일 | 비고 |
|------|------|------|
| K4: `prettier --check`를 `check.sh`에 추가하고 `layout.tsx` 포맷 수정 | `tools/check.sh`, `apps/web/src/app/layout.tsx` | |
| U12: 라벤더(#6C63FF)·웜 화이트 테마 적용 | `Stepper.tsx:25`, `globals.css` | Plan 2 UI 작업과 함께 |
| S6: HC-SR501 리피트 트리거(H) 점퍼·지연 노브 설정을 배선 문서에 추가 | `hardware/wiring.md` | 트랙 C/D |

---

## 10. 설계서 역갱신 필요

구현이나 계획이 설계서보다 먼저 정한 사항 가운데 **이미 반영된 것**은 다음과 같다.
- 결정 D1(IDLE 진입 절단): §3.4 L244, §11.1 L486
- 결정 D2(완전 사이클 절단): §3.3 L207, §11.1 L487
- gaze 이동 400 ms ease-in-out: §3.3 L199

아래 항목은 설계서 본문에 **아직 반영되지 않았다**.

- [ ] **§3.1 `name`, `label` 길이**: `name` 1..20자, `label` 1..12자. 근거는 펌웨어 버퍼 20×3 B, 12×3 B (`config.ts:15-16,44-45`, `LampConfig.h:7,29`)
- [ ] **§3.1 20 ms 배수 규칙**: `durationMs`와 모든 `timing.*Ms`는 20의 배수 (`config.ts:28,68-71`, vectors README 비교 방법 3)
- [ ] **§3.1 timing 범위**: `repeatIntervalMs` 1000..120000, `presenceTimeoutMs` 1000..300000, `pirCooldownMs` 0..60000 (`config.ts:69-71`)
- [ ] **§3.2 프리셋 표**: `endMs` 열 추가(8000/6000/12000/8000/24000/24000), `ALL_PACKED`에 `pir off @3000` 반영, `PRESENCE_TIMEOUT_MID_MOTION` 행 추가 (`scenario.ts:37-93`)
- [ ] **§3.3 벡터 형식·개수**: `id`, `tolerance {angleDeg:2, timeMs:40}`, `stateTransitions[].remaining`, 키프레임 표본 규칙(500 ms 간격 + 전이 시각 + 동작 중 IDLE 진입이면 진입 + 200 ms), 총 12개(9 + 테스트용 3종). 근거는 `vectors/README.md`, `timeline.ts:14-23`
- [ ] **§3.3 return**: "400 ms 동안 rest로 복귀"에 ease-in-out 명시 (`motion.ts:102-106`)
- [ ] **§3.3 파형**: shaking은 gaze에서 시작하는 사인파, pulse는 최대 밝기에서 시작하는 코사인, pointing 두드림은 sign(down−rest) 한 방향 반사인파. 두드림은 설계(±8°)와 구현 중 하나로 통일 (`motion.ts:42-65`, `led.ts:12-16`)
- [ ] **§3.3 OLED "All set!"**: `allReady.showReasonOnOled`에 따라 표시 여부 결정 (`gaze.ts:28-29`)
- [ ] **§3.4 재알림 시각**: `lastAlertStart + max(repeatIntervalMs, 400 + durationMs + 400)` (`stateMachine.ts:124-127`, 계획 Review Focus 4)
- [ ] **§3.4 MISSING 중 remaining 목록 변경**: 같은 상태(MISSING)의 `evt:state`를 다시 낸다는 규칙 (`stateMachine.ts:119-122`, vectors README 형식)
- [ ] **§4.2 `setConfig` 응답**: `persisted:true|false`와 `warning:"nvs_save_failed"`, 실패 시 RAM 적용 유지 (`SerialProtocol.cpp:44-55`, 펌웨어 README:23,31)
- [ ] **§4.2 기타 응답**: 알 수 없는 명령 `{"ok":false,"error":"unknown cmd"}`, 4096 B 초과 줄 `evt:log warn "line too long"`, 부팅 시 `nvs_load_failed_using_defaults` 로그
- [ ] **§8 파싱 실패 문자열**: R2 결정 결과 반영 (`"parse"` 또는 `"invalid JSON"`)
- [ ] **§7 펌웨어 구조**: `native` 환경, `test/fixtures/default-config.json`(`pnpm gen`이 생성), DEFAULT 정의 위치(`ConfigStore.cpp`), 20 ms 고정 격자 + 최대 5틱 따라잡기 (`main.cpp:7-37`)
- [ ] **§11 레이어 표**: `src/components/*`(Presentation 공용), `src/lib/planRequest.ts`(요청·응답 DTO 스키마) 추가
- [ ] **§11.1 결정 D3 (신규)**: 선점 시 시작 자세 (C17)
- [ ] **§13 구현 순서 체크**: 1–3 완료, 4는 스캐폴딩과 store만 완료로 표시
- [ ] **헤더 Status**: 팀 승인 여부에 따라 Draft에서 갱신

---

## 11. 다음 행동 권고

### 11.1 설계서 역갱신 항목 (우선순위 순)

1. §11.1에 **결정 D3(선점 시 시작 자세)** 추가. 엔진 수정(9.1-🔴2)과 같은 PR에서 처리
2. §3.4 **부분 집음 gaze 갱신의 구체 규칙**(언제 재이동하는지, 몇 ms인지) 명시. 엔진 수정(9.1-🔴1)과 같은 PR에서 처리
3. §3.1 길이·범위·20 ms 배수 제약 (스키마 계약 문서이므로 펌웨어 팀이 참조함)
4. §3.4 재알림 시각 `max(...)` 규칙
5. §3.2 프리셋 표(`endMs`, `ALL_PACKED` pir off, `PRESENCE_TIMEOUT_MID_MOTION`)와 §3.3 벡터 형식·개수
6. §4.2·§8 프로토콜 응답(`persisted`, `unknown cmd`, 파싱 실패 문자열)
7. §3.3 파형·OLED 세부, §7·§11 경로, §13 체크

### 11.2 Plan 2–4 작성 시 반드시 담을 연기 항목

**Plan 2 — Web app (트랙 A).** 후속 계획 표에 **명시되지 않은** 항목에 ★를 붙였다.
- `/api/plan` 실제 Claude tool use (`propose_lamp_plan`), 한국어 시스템 프롬프트, `@anthropic-ai/sdk`, `src/lib/anthropic.ts` (E3, A9)
- ★ 검증 실패 시 1회 재시도, 이후 `DEFAULT_CONFIG` + "기본 설정으로 시작합니다" (E6, §8)
- ★ 에러 코드 502(폴백 config 포함), 500 (E9)
- store의 `chat`, `device` 슬라이스 (A6)
- `ChatPanel`/`PlanCard`(Edit/Accept), `PriorityList`(dnd-kit), `BehaviorPicker`, `TimingPanel`, `CalibrationPanel`(라이브 `setServo`, 0..180 클램프), `ApplyPanel`/`DeviceStatus`(라이브 이벤트 로그) (U4–U7, U11)
- `DeviceTransport` + `WebSerialTransport`: 3 s 타임아웃, non-JSON 라인 무시, `evt:boot` 또는 2.5 s 대기 후 `ping`, `arm` (E26, E27)
- ★ `setConfig` 무응답 시 재전송 1회, 실패 표시, 재연결 버튼 (R1)
- ★ Web Serial 미지원·권한 거부 시 Apply 비활성 + 안내 (E28)
- ★ `NEXT_PUBLIC_DEFAULT_TRANSPORT`를 `.env.example`과 env 검증에 추가 (K8)
- ★ 라벤더·웜 화이트 비주얼 (U12)
- Integration 테스트: 모델 응답 모킹 → 검증 → store (T2)

**Plan 3 — Simulation (트랙 B)**
- `LampScene`/`LampModel`(베이스, 하박, 상박, 원뿔 헤드, 받침판 3칸, 문), remaining 물건만 렌더 (U8, U13)
- `TimelinePlayer`(재생, 일시정지, 스크럽, 상태 라벨, 체크리스트), `ScenarioPicker`(SCENARIOS + 커스텀), spotlight ∝ keyframe `led` (U9, U10, U13)
- 9.1의 엔진 수정(S8, D3) 결과를 시뮬레이션에서 시각적으로 검증

**Plan 4 — Firmware (트랙 C)**
- `Sensors`(핀맵 §6.1, 30 ms 디바운스, PIR 쿨다운, mock 모드), `StateMachine`, `MotionPlayer`, C++ `MOTION_CONSTANTS`, `Actuators`(ESP32Servo ×2 attach 직후 rest, `allocateTimer` 분리, FastLED, SSD1306) (A4, S12, H5, F5–F8, E25)
- `SerialProtocol` 나머지: `test`, `setServo`, `mock`, `mode`, `arm`, `evt:state`, `evt:keyframe` (E14–E18, E20, E21)
- native 테스트로 `vectors/*.json` 비교, `tools/hil-check.ts` (C20, F10, T3)
- 브라운아웃 재부팅 시 IDLE 복귀, 재부팅 후 Config 유지 HIL 검증 (R5, T11)
- 미결 Q1(DOOR_WARNING 중 remaining→0), Q2(부팅 시 이미 열린 문, 이미 HIGH인 PIR) 결정
- ★ 이식은 **9.1 엔진 수정이 끝난 뒤** 시작

**어느 계획에도 없는 항목 (트랙 D에 배정 권장)**
- ★ §5.5 시연 동선 체크리스트 (U15)
- ★ `docs/04-report/rehearsal.md` 리허설(실물 3A/3B/4 10회 연속) (T4)
- ★ HC-SR501 리피트 트리거(H) 설정 문서화 (S6)

### 11.3 진짜 gap 수정 우선순위

| 순위 | ID | 내용 | 범위 | 이유 |
|:----:|----|------|------|------|
| 1 | S8 | 부분 집음 시 gaze 대상 갱신 | Foundation (엔진) | 설계 §3.4에 명시된 규칙. Plan 4가 현재 엔진을 그대로 이식하면 gap이 두 곳으로 번짐 |
| 2 | (⚠️ C17) | 선점 시 자세 불연속 → 결정 D3 | Foundation (엔진) + 팀 결정 | ❌는 아니지만 실물 서보 충격과 "안전 상태" 원칙에 직결되고, 현재 테스트가 잘못된 동작을 고정함 |
| 3 | U15 | 시연 동선 체크리스트 | 트랙 D | 12월 시연 전까지만 있으면 되므로 일정 여유 있음 |
| 4 | T4 | 리허설 체크리스트 | 트랙 D | W4 리허설 전에 작성 |

PDCA 상태
- Foundation 범위가 92%이므로 `foundation`은 9.1의 🔴 2건을 고친 뒤 `/pdca report foundation`으로 진행할 수 있다.
- `departure-assistant-lamp` 전체는 68%다. 남은 차이는 대부분 Plan 2–4 연기분이라 `/pdca iterate`(자동 수정) 대상이 아니다. 각 트랙 마일스톤마다 `/pdca analyze`를 다시 실행하는 것을 권장한다.
- `docs/.pdca-status.json`의 `matchRate`는 이 보고서를 반영해 갱신한다.

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 0.1 | 2026-11-10 | 최초 gap 분석 (master 7d0b6d8, Foundation 완료 시점) | gap-detector (Claude) |
