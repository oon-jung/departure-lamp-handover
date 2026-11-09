# Personal Departure Assistant Lamp — 설계서 (Design)

> **Summary**: AI 채팅 → 설정 → 3D 시뮬레이션 → ESP32 램프를 관통하는 단일 설정 객체(LampConfig)와, 시뮬레이션·펌웨어가 공유하는 동작 규칙(BehaviorTimeline), 디바이스 상태 머신·통신 프로토콜·핀맵을 정의한다.
>
> **Project**: Personal Departure Assistant Lamp (Team 전류애)
> **Version**: 0.1.0
> **Author**: Claude (팀 기획 자료 기반)
> **Date**: 2026-11-09
> **Status**: Draft (팀 승인 대기)
> **Planning Doc**: [departure-assistant-lamp.plan.md](../../01-plan/features/departure-assistant-lamp.plan.md)

표기: 🟦 = Claude 제안(팀이 바꿀 수 있음). 표기 없는 것은 팀 자료에서 온 결정.

---

## 1. 개요

### 1.1 설계 목표

1. **하나의 계약**: `LampConfig` 하나가 채팅 출력 → UI 상태 → 시뮬레이션 입력 → 펌웨어 저장값으로 그대로 흐른다. 변환 계층이 없다.
2. **시뮬 = 실물**: 동작 규칙을 자연어 스펙 + 테스트 벡터로 한 곳에 정의하고, TS 엔진과 C++ 펌웨어가 같은 벡터를 통과한다.
3. **오프라인 시연 가능**: AI 제안 이외의 모든 단계는 인터넷 없이 동작.
4. **4주 안에 끝나는 단순함**: 서버 DB 없음, 계정 없음, 전송은 USB 시리얼.

### 1.2 설계 원칙

- 스키마 먼저, 구현은 뒤에. 스키마 변경은 PR + 전원 리뷰.
- 펌웨어는 "타임라인 재생기"가 아니라 "같은 규칙의 독립 구현"이다 (ESP32가 혼자 판단해야 하므로). 대신 규칙을 아주 단순하게 유지한다.
- 모든 시간 상수·각도는 Config에 있거나 캘리브레이션 값이다. 하드코딩 금지.
- 디바이스는 항상 안전 상태(대기 자세, LED 약함)로 복귀한다.

---

## 2. 아키텍처

### 2.1 컴포넌트 다이어그램

```
┌──────────────────────────── apps/web (Next.js) ────────────────────────────┐
│                                                                            │
│  /chat ──▶ /customize ──▶ /simulate ──▶ /apply                             │
│    │           │              │             │                              │
│    │     Zustand store: { config: LampConfig, chat, device }               │
│    │           │              │             │                              │
│  POST /api/plan        behavior-engine   DeviceTransport                   │
│  (Claude tool use)     (TS) ─▶ Timeline   ├─ WebSerialTransport (기본)     │
│    │                        │             └─ HttpTransport (Stretch)       │
│    ▼                        ▼                     │                        │
│  lamp-schema (zod)     R3F LampModel              │ NDJSON over USB        │
└────────────────────────────────────────────────────┼────────────────────────┘
                                                     ▼
┌──────────────────────── firmware/lamp-esp32 (PlatformIO) ──────────────────┐
│  SerialProtocol ─▶ ConfigStore(NVS) ─▶ StateMachine ─▶ MotionPlayer        │
│       ▲                                   ▲               │                 │
│  Sensors: PIR · SW×3 · Reed ──────────────┘        Servo(pan,tilt) · LED · OLED │
└────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 데이터 흐름

```
자연어 ─▶ Claude(tool: propose_lamp_config) ─▶ LampConfig(검증) ─▶ store
store.config + Scenario ─▶ behavior-engine.buildTimeline() ─▶ Keyframe[] ─▶ R3F 재생
store.config ─▶ transport.setConfig() ─▶ ESP32 NVS ─▶ StateMachine이 런타임에 참조
센서 이벤트 ─▶ StateMachine ─▶ MotionPlayer(펌웨어 내부 규칙으로 동일 동작 생성)
ESP32 ─▶ {"evt":"state",...} ─▶ (Stretch) 웹에서 실물 상태 미러링
```

### 2.3 의존성

| 컴포넌트 | 의존 | 목적 |
|----------|------|------|
| apps/web | lamp-schema, behavior-engine | 타입·검증·시뮬 |
| behavior-engine | lamp-schema | Config 타입 |
| firmware | lamp-schema의 **JSON Schema 문서 + 테스트 벡터** (코드 의존 없음, 수동 동기화) | 규칙 일치 |
| apps/web/api/plan | `@anthropic-ai/sdk` | AI 제안 |

---

## 3. 데이터 모델 (단일 계약)

### 3.0 물리 의미 정의 (모든 규칙의 전제)

**받침판(스위치) 위에 남아 있는 물건 = 두고 가는 물건.** 집에 있을 때 지갑·열쇠·우산은 각자 받침판 위에 놓여 있고(스위치 눌림), 나갈 때 집어 들면 스위치가 풀린다.

| 스위치 상태 | 의미 | 용어 |
|-------------|------|------|
| 눌림 (물건이 자리에 있음) | 아직 안 챙김 → 두고 갈 위험 | **remaining** |
| 풀림 (자리가 비었음) | 챙겼음 | **taken** |

- 상태 3A "모두 챙김" = enabled 슬롯이 전부 taken.
- 상태 3B "누락" = remaining 슬롯이 하나 이상. 램프는 **remaining 중 우선순위가 가장 높은 물건의 자리**를 바라본다 (페르소나 이미지 02컷: 책상 위에 남은 열쇠를 가리킴).
- 상태 4 "문 열림 경고" = 문이 열렸는데 remaining 슬롯이 있음.
- 알림 중 사용자가 물건을 집으면(스위치 풀림) 즉시 재평가 → remaining 0이면 ALL_READY로 전이.

근거: 팀 docx "램프 누락된 물건 방향 시선 이동", 페르소나 이미지 02컷. ✅ 2026-11-09 팀 확인 완료.

### 3.1 LampConfig

```typescript
// packages/lamp-schema/src/config.ts  — zod로 정의, JSON Schema 자동 생성
export type ItemId = 'wallet' | 'keys' | 'umbrella' | 'earbuds' | 'custom';

export interface ItemSlot {
  id: ItemId;
  label: string;          // UI 표시명 (언어 자유)
  oledLabel: string;      // OLED 표시명, ASCII 1..10자 (zod regex ^[\x20-\x7E]{1,10}$). 한글 OLED는 §5.4 참조
  enabled: boolean;       // 꺼진 슬롯은 스위치 상태를 무시
  switchIndex: 0 | 1 | 2; // 물리 마이크로 스위치 번호 (자리). 슬롯 간 중복 불가
}

export type MotionType = 'pointing' | 'nodding' | 'shaking' | 'none';
export type Intensity = 'low' | 'medium' | 'high';
export type LedPattern = 'steady' | 'pulse' | 'blink';

export interface BehaviorSpec {
  motion: MotionType;
  intensity: Intensity;   // 진동 진폭·속도·밝기 스케일 (§3.3). 시선 타겟 각도에는 적용하지 않음
  repeat: number;         // 1..5, nodding/shaking 사이클 수. pointing은 홀드 중 "두드림" 횟수
  durationMs: number;     // 500..10000, 이 동작 1회의 전체 길이 (유일한 길이 정의. 기획의 "5 sec" = 5000)
  led: { brightness: number /*0..100*/; pattern: LedPattern };
  showReasonOnOled: boolean;
}

export interface LampConfig {
  schemaVersion: 1;
  name: string;                    // "My Custom Setting"
  items: ItemSlot[];               // 우선순위 순서 (index 0 = 1순위). 길이 1..3
  behaviors: {
    missingItem: BehaviorSpec;     // 상태 3B — 기본 pointing
    allReady: BehaviorSpec;        // 상태 3A — 기본 nodding
    doorWarning: BehaviorSpec;     // 상태 4  — 기본 shaking
  };
  timing: {
    checkDelayMs: number;          // PIR 감지 후 물건 확인까지 대기 (기본 200, 0..3000)
    repeatIntervalMs: number;      // MISSING 유지 중 재알림 간격, 동작 시작 기준 ("15 sec" → 15000)
    presenceTimeoutMs: number;     // 마지막 PIR HIGH 이후 이 시간 동안 무신호면 IDLE 복귀 (기본 20000)
    pirCooldownMs: number;         // IDLE에서 재트리거 억제 (기본 3000)
  };
  idle: { ledBrightness: number }; // 대기 시 조명 (기본 30)
  calibration: {
    pan:  { rest: number; user: number; slots: [number, number, number] }; // 도(deg) 0..180, slots[i] = switchIndex i의 자리
    tilt: { rest: number; down: number };  // down = 물건 볼 때 숙임. 끄덕 방향은 sign(down - rest)를 따른다
  };
}
```

**AI가 채우는 부분과 사람이 채우는 부분을 나눈다**: `LampPlanInput = Pick<LampConfig, 'name' | 'items' | 'behaviors' | 'timing' | 'idle'>`. `calibration`은 AI 도구 스키마에서 제외하고 서버가 `currentConfig.calibration`(없으면 DEFAULT)과 병합한다. 그래야 "Edit" 대화가 사용자가 맞춘 서보 각도를 덮어쓰지 않는다.

기본값 세트 `DEFAULT_CONFIG`는 스키마 패키지가 제공한다 (AI 실패 시 폴백, 펌웨어 초기값과 동일).

### 3.2 Scenario (시뮬레이션·테스트 입력) — 이벤트 타임라인

```typescript
export type ScenarioEvent =
  | { tMs: number; type: 'pir'; value: boolean }            // 사람 감지 on/off
  | { tMs: number; type: 'switch'; index: 0|1|2; remaining: boolean } // 물건을 두다(true)/집다(false)
  | { tMs: number; type: 'door'; open: boolean };

export interface Scenario {
  id: string;
  label: string;
  initialRemaining: [boolean, boolean, boolean]; // t=0에 각 자리에 남아 있는 물건
  events: ScenarioEvent[];                        // tMs 오름차순
  endMs: number;                                  // 시뮬레이션 길이
}
```

프리셋 (페르소나 이미지의 3개 시나리오):

| id | initialRemaining | events | 기대 상태 흐름 |
|----|------------------|--------|----------------|
| `ITEM_MISSING_KEYS` | `[false, true, false]` (keys만 남음) | pir on @500 | IDLE → CHECKING → MISSING(keys) |
| `ALL_PACKED` | `[false, false, false]` | pir on @500 | IDLE → CHECKING → ALL_READY → IDLE |
| `DOOR_OPEN_WARNING` | `[false, true, false]` | pir on @500, door open @4000 | … → MISSING → DOOR_WARNING → IDLE |
| `PICKUP_DURING_ALERT` (테스트용) | `[false, true, false]` | pir on @500, switch 1 remaining=false @2500 | MISSING → ALL_READY |
| `TWO_MISSING_REPEAT` (테스트용) | `[true, true, false]` | pir on @500 (presence 유지) | MISSING(1순위) → 재알림 시 MISSING(2순위) |

### 3.3 BehaviorTimeline 규칙 (시뮬·펌웨어 공통, 🟦)

출력 단위: `Keyframe { tMs, pan, tilt, led, oledText }` — `led`는 0..100 정수(점멸 off 구간은 0, 그 외 패턴은 순간 밝기). 펌웨어 `evt:keyframe`도 같은 필드명·단위를 쓴다. 키프레임 사이는 선형 보간(펌웨어는 20 ms 틱). 아래 상수(각도·ms)는 **엔진 상수 테이블** `MOTION_CONSTANTS`에 모아 두고 TS/C++ 양쪽에 같은 이름으로 둔다(사용자 노출 설정은 아니지만 하드코딩 산재 금지).

| Intensity | 진동 진폭 배율 | 속도 배율 | LED 밝기 배율 |
|-----------|:--------------:|:---------:|:-------------:|
| low | 0.6 | 0.8 | 0.7 |
| medium | 1.0 | 1.0 | 1.0 |
| high | 1.4 | 1.3 | 1.0 (blink 주기 2배 빠름) |

진폭 배율은 **진동(끄덕 깊이, 흔들기 폭, 두드림)에만** 적용한다. 캘리브레이션 타겟 각도(slots, user, down)는 배율 없이 그대로 쓴다.

**시선 타겟 규칙 (모든 모션 공통)**

| 상황 | gazePan | gazeTilt |
|------|---------|----------|
| missingItem (3B) | `calibration.pan.slots[switchIndex of 1순위 remaining]` | `tilt.down` |
| allReady (3A) | `calibration.pan.user` | `tilt.rest` |
| doorWarning (4) | `calibration.pan.slots[1순위 remaining]` (문 쪽 각도가 없으므로 물건을 봄 🟦) | `tilt.down` |

모든 모션은 먼저 400 ms(ease-in-out) 동안 gaze 자세로 이동한 뒤 본 동작을 한다. 그래서 missingItem에 nodding을 고르면 "물건을 보며 끄덕"(페르소나 Style 2)이 된다.

모션 프리미티브 (기준값 medium, gaze 이동 400 ms 이후부터):

- **pointing**: gaze 자세 홀드. `repeat>1`이면 홀드 중 1000 ms 간격으로 `repeat-1`회 tilt를 ±8° "두드림"(200 ms). `durationMs` 끝까지.
- **nodding**: tilt gaze → gaze + 20°·sign(down−rest) → gaze, 1사이클 600 ms, `repeat`회. pan은 gaze 유지.
- **shaking**: pan gaze−25° ↔ gaze+25°, 반사이클 250 ms, `repeat` 왕복. tilt는 gaze 유지.
- **none**: 서보는 gaze 자세만, LED·OLED만 변함.
- 본 동작이 `durationMs` 안에 끝나면 남은 시간은 gaze 자세로 홀드. 반복 수가 `durationMs`를 초과하면 잘린다(끄덕·흔들기는 완전한 사이클 단위로, §11 결정 D2).
- 동작 종료(return) : 400 ms 동안 rest 자세·`idle.ledBrightness`로 복귀. OLED는 **상태가 IDLE/ALL_READY로 바뀔 때만** 클리어하고, MISSING 유지 중 재알림 사이에는 누락 목록을 계속 표시한다.

LED 패턴: `steady` 고정, `pulse` 1.2 s 주기 사인파(최소 20%), `blink` 300 ms on/off(high는 150 ms). LED 변화는 gaze 이동과 동시에(t=0) 시작한다 — "경고 시작" 측정 기준은 이 LED 변화 시점이다.

OLED 텍스트: 3B/4에서 `showReasonOnOled`이면 1행 "Missing:", 2행 이후 remaining 물건의 `oledLabel`을 우선순위 순으로. 3A는 "All set!".

**remaining 물건이 둘 이상이면** gaze는 우선순위가 가장 높은 것, OLED는 전부. 재알림마다 gaze 대상을 다음 remaining 물건으로 순환 🟦.

테스트 벡터: `packages/lamp-schema/vectors/*.json` — `{config, scenario, expected: {stateTransitions: [{tMs,state}], keyframes: Keyframe[](주요 시점만, 허용 오차 ±2°, ±40 ms)}}`. 1차 9개(3 모션 × 시나리오 3종) + 테스트용 시나리오 2종. 펌웨어는 `mock` 모드에서 같은 이벤트를 주입받고 `evt:state`/`evt:keyframe`을 내보내 비교한다.

### 3.4 펌웨어 상태 머신 (팀 docx 상태 1~4)

```
   ┌──────────────────────────────────────────────────────────────────┐
   │                                                                  │
   ▼        PIR rising (cooldown 밖)                                   │
┌───────┐ ─────────────────────▶ ┌──────────┐ checkDelayMs 후 스위치 읽기│
│ IDLE  │                        │ CHECKING │                          │
└───────┘                        └──────────┘                          │
   ▲                               │        │                          │
   │                    remaining 0 │        │ remaining ≥ 1            │
   │                               ▼        ▼                          │
   │  동작 1회 종료 후        ┌───────────┐ ┌───────────┐  presenceTimeoutMs 동안 PIR 無
   ├────────────────────────│ ALL_READY │ │  MISSING  │──────────────────┘
   │                         │   (3A)    │ │   (3B)    │◀┐ repeatIntervalMs마다 재알림
   │                         └───────────┘ └───────────┘ │ (presence 유지 중)
   │                               ▲          │  │       │
   │        remaining → 0 (물건 집음)│──────────┘  │ reed open & remaining ≥ 1
   │                                            ▼
   │                                   ┌──────────────┐
   └───────────────────────────────────│ DOOR_WARNING │ 동작 1회 종료 → IDLE
         (문 닫힘이어도 1회는 끝까지 재생)  │     (4)      │
                                       └──────────────┘
```

- **ALL_READY**는 1회성: 동작 종료 후 IDLE. (사람이 아직 있어도 재알림 없음.)
- **MISSING**은 지속 상태: 첫 알림 재생 → 동작 종료 후 rest 자세로 복귀(§3.3 return, OLED 누락 목록은 유지) → 마지막 알림 시작으로부터 `repeatIntervalMs` 후 재알림(gaze 대상 순환). 마지막 PIR HIGH 이후 `presenceTimeoutMs` 무신호면 IDLE 복귀(재생 중인 동작은 끊고 400 ms 안에 rest로, §11 결정 D1). PIR 센서의 자체 홀드 시간은 최소로 설정하고, 리피트 트리거 모드(H)로 둔다.
- 알림 중 스위치가 **풀리면**(물건 집음) 즉시 재평가: remaining 0 → ALL_READY(짧은 nodding) → IDLE. remaining이 남으면 현재 알림은 이어가되 gaze 대상을 갱신한다.
- 알림 중 스위치가 **눌리면**(물건을 다시 내려놓음) remaining에 추가만 하고 전이는 없다.
- `reed open`은 CHECKING/ALL_READY/MISSING/IDLE 어디서든 remaining ≥ 1이면 DOOR_WARNING으로 선점(preempt). remaining 0이면 무시. IDLE에서 문이 열렸는데 remaining이 있으면(PIR을 못 봤어도) 경고한다 🟦.
- 모든 접점 입력은 30 ms 디바운스. PIR은 IDLE에서만 `pirCooldownMs` 적용.
- `armed=false`(시연용 disarm, §4.2)이면 센서를 읽되 전이하지 않는다.

---

## 4. 인터페이스 명세

### 4.1 웹 API

| Method | Path | 설명 | Auth |
|--------|------|------|------|
| POST | `/api/plan` | 대화 이력 + 현재 config → 어시스턴트 메시지 + (있으면) 새 LampConfig | 없음 (로컬/팀 사용) |

#### `POST /api/plan`

Request:
```json
{
  "messages": [{ "role": "user", "content": "I'm leaving the house. I often forget my wallet..." }],
  "currentConfig": null
}
```
Response (200):
```json
{
  "assistantMessage": "Got it! Here's a recommended setting...",
  "config": { "schemaVersion": 1, "name": "...", "items": [...], "behaviors": {...}, "timing": {...}, "idle": {...}, "calibration": {...} },
  "configChanged": true
}
```
구현: Claude Messages API, 시스템 프롬프트에 역할·제약(슬롯 3개, 모션 3종, 단위 ms, `oledLabel`은 ASCII), `tools: [{ name: "propose_lamp_plan", input_schema: <LampPlanInput JSON Schema> }]` — **calibration은 도구 스키마에 없다**(§3.1). 서버는 tool_use 입력을 zod로 검증 → `currentConfig.calibration ?? DEFAULT.calibration`과 병합 → 전체 LampConfig를 다시 검증해 반환. 검증 실패 시 에러를 모델에 돌려 1회 재시도; 그래도 실패면 `DEFAULT_CONFIG` + 안내 문구. 대화 언어는 §5.4의 결정을 따른다. 모델 ID·파라미터는 구현 시 `claude-api` 스킬 기준으로 확정. API 키는 서버 전용 환경변수 `ANTHROPIC_API_KEY`.

에러: `400` 입력 스키마 위반, `502` 모델 호출 실패(폴백 config 포함), `500` 기타.

### 4.2 디바이스 프로토콜 (NDJSON over Serial, 115200 8N1) 🟦

웹 → 디바이스 (한 줄 = 한 JSON):

| cmd | payload | 응답 |
|-----|---------|------|
| `ping` | — | `{"ok":true,"cmd":"ping","fw":"0.1.0","schemaVersion":1}` |
| `setConfig` | `{"config": LampConfig}` | `{"ok":true,"cmd":"setConfig"}` 또는 `{"ok":false,"cmd":"setConfig","error":"..."}` |
| `getConfig` | — | `{"ok":true,"cmd":"getConfig","config":{...}}` |
| `test` | `{"motion":"nodding","intensity":"medium","repeat":2}` | 즉시 1회 재생, `{"ok":true}` |
| `setServo` | `{"pan":90,"tilt":60}` | 캘리브레이션용 직접 제어 |
| `mock` | `{"pir":true,"remaining":[false,true,false],"door":false}` | 테스트 모드에서 센서 대체 (remaining 의미는 §3.0) |
| `mode` | `{"mode":"live"\|"mock"}` | 센서 소스 전환 |
| `arm` | `{"armed":true\|false}` | 시연용. false면 센서를 읽되 상태 전이를 멈춤 (조작자가 PIR 범위 안에 있을 때) |

디바이스 → 웹 (비요청 이벤트):

```json
{"evt":"boot","fw":"0.1.0","configLoaded":true}
{"evt":"state","state":"MISSING","remaining":["keys"],"tMs":123456}
{"evt":"keyframe","tMs":123480,"pan":120,"tilt":55,"led":80}   // mock 모드에서만, 테스트 벡터 비교용 (§3.3과 동일 필드)
{"evt":"log","level":"info","msg":"config saved"}
```

구현 주의 (빌더 검토 반영):
- LampConfig는 ≈ 1 KB 한 줄. ESP32 Arduino의 기본 RX 버퍼는 256 B이므로 `Serial.setRxBufferSize(4096)`을 `Serial.begin()` **전에** 호출하고, 시리얼 읽기는 20 ms 틱과 무관하게 매 `loop()`마다 한다.
- ArduinoJson **7.x**의 `JsonDocument`(용량 인자 없음)를 쓴다. `StaticJsonDocument`는 v7에서 deprecated.
- DevKit은 **포트를 열면 DTR/RTS로 자동 리셋**된다. 따라서 (a) 서보는 `attach` 직후 rest 각도로 세팅, (b) 부팅 직후 ROM 로그 등 non-JSON 라인은 웹에서 무시, (c) 웹 `connect()`는 `evt:boot`를 받거나 2.5 s가 지난 뒤 `ping`을 보낸다, (d) "Apply"는 램프를 리셋시키므로 시연 동선에서 Apply → arm → 접근 순서를 지킨다. 리셋을 피하려면 USB 케이블의 DTR 미연결 어댑터 또는 Wi-Fi(Stretch)를 쓴다.

### 4.3 DeviceTransport (웹 측 추상화)

```typescript
interface DeviceTransport {
  connect(): Promise<DeviceInfo>;     // Web Serial: navigator.serial.requestPort()
  disconnect(): Promise<void>;
  send(cmd: DeviceCommand): Promise<DeviceResponse>; // 3 s 타임아웃
  onEvent(cb: (e: DeviceEvent) => void): () => void;
}
```
구현: `WebSerialTransport` (기본), `HttpTransport` (Stretch: `POST http://lamp.local/config`). Web Serial은 Chrome/Edge 데스크톱에서만 동작 → 미지원 브라우저면 "Apply" 버튼에 안내.

---

## 5. UI/UX 설계

### 5.1 화면 흐름 (기획 보드 7단계 → 4 라우트)

```
/chat ───────▶ /customize ───────▶ /simulate ───────▶ /apply
 1.입력          3.우선순위           5.시뮬레이션         6.확인·저장
 2.AI제안        4.모션/타이밍        (Re-simulate)        7.디바이스 상태
 (Edit/Accept)   (Priority|Behavior|More 탭)               (Edit Again)
```
상단에 7단계 스테퍼 고정. 모든 라우트가 같은 Zustand store를 읽는다. store는 `localStorage`에 자동 저장(FR-12).

### 5.2 컴포넌트

| 컴포넌트 | 위치 | 책임 |
|----------|------|------|
| `ChatPanel`, `PlanCard` | `features/chat/` | 대화, 제안 카드(Edit/Accept) |
| `PriorityList` (dnd-kit) | `features/customize/` | 드래그 정렬, 슬롯 on/off, 스위치 번호 매핑 |
| `BehaviorPicker` | `features/customize/` | 상황별 모션·강도·반복·LED |
| `TimingPanel`, `CalibrationPanel` | `features/customize/` | 시간 상수, 서보 각도(디바이스 연결 시 `setServo` 라이브 미리보기) |
| `LampScene`, `LampModel` | `features/simulate/` | R3F: 베이스(원기둥)·하박·상박·헤드(원뿔) + 책상 위 물건 3개 + 문 |
| `TimelinePlayer` | `features/simulate/` | 재생/일시정지/스크럽, 현재 상태 라벨, 체크리스트 |
| `ScenarioPicker` | `features/simulate/` | 3개 프리셋 + 커스텀 |
| `ApplyPanel`, `DeviceStatus` | `features/apply/` | 연결, 전송, 결과, 라이브 이벤트 로그 |

### 5.3 비주얼

기획 보드의 라벤더(#6C63FF 계열) 포인트 + 웜 화이트 배경. 시뮬레이션 조명은 실제 LED 밝기에 연동(spotlight intensity). 시뮬레이션 장면은 받침판 3칸을 그리고 **remaining인 물건만 받침판 위에 렌더링**한다(§3.0).

### 5.4 언어 (✅ 2026-11-09 팀 결정: 옵션 A + 영문 OLED)

| 영역 | 옵션 A: 한국어 UI·채팅 | 옵션 B: 영어 UI·채팅 (기획 보드 그대로) |
|------|------------------------|------------------------------------------|
| 채팅/AI | 시스템 프롬프트 한국어, 심사자가 한국어로 입력 | 영어 |
| UI 카피 | 한국어 | 영어 |
| OLED | `oledLabel`은 어느 경우든 **ASCII**(Adafruit_SSD1306 기본 폰트). 한글 OLED가 필요하면 U8g2 + 한글 폰트로 교체(플래시 +100 KB 내외, 1주 추가) | ASCII |

🟦 권장: 옵션 A(한국어 UI·채팅) + OLED는 ASCII(`Wallet`, `Keys`, `Umbrella`). AI가 `label`은 한국어, `oledLabel`은 영어로 채우게 한다.

### 5.5 시연 동선 (PIR 문제 대응 🟦)

1. 노트북 USB로 Apply → `evt:boot` 후 `getConfig`로 저장 확인.
2. `arm:false` 상태에서 조작자가 물건을 받침판에 올리고 PIR 범위 밖으로 이동(또는 USB 3 m 연장선, 또는 ESP32 전원을 보조배터리로 교체 — NVS에 저장되어 있으므로 리부팅 무관).
3. 웹에서 `arm:true` → 심사자가 접근 → 3B → 물건 집음/문 열기 시연.
4. PIR은 접근 경로 쪽으로만 향하게 하고 측면은 종이 차폐.

---

## 6. 하드웨어 설계

### 6.1 핀맵 (ESP32 DevKit 30핀 🟦)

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

### 6.2 전원

- ESP32: USB 5V (시연 시 노트북 또는 어댑터).
- 서보: 별도 5V ≥ 3A 어댑터 → DC 잭 → 서보 V+. 470 µF 전해 커패시터 병렬. **GND는 ESP32와 공통**.
- OLED·센서: ESP32 3V3 (PIR은 5V 입력이 더 안정적이면 5V, 출력은 3.3V 호환).

### 6.3 기구 (기성 관절 램프 개조)

- PAN: 베이스 안에 MG996R 고정, 서보 혼에 램프 기둥 결합(기둥을 베이스에서 분리해 회전판 위에 올림).
- TILT: 헤드 관절에 MG90S. 헤드가 무거우면 상박-헤드 관절 대신 **상박 전체를 틸트**하거나 쉐이드를 경량으로 교체.
- 물건 자리: 베이스 앞 3칸 받침판(두께 3 mm) 밑에 레버형 마이크로 스위치. 받침판 가장자리를 힌지처럼 테이프로 고정해 지렛대 효과.
- 리드 스위치: 문틀에 스위치, 문에 자석. 시연에서는 미니 문 모형(판자+경첩) 🟦.

---

## 7. 펌웨어 구조

```
firmware/lamp-esp32/
├── platformio.ini          # board = esp32dev, framework = arduino
├── src/
│   ├── main.cpp            # setup/loop: 20 ms 틱 스케줄러
│   ├── config/ConfigStore.{h,cpp}   # NVS(Preferences) ↔ LampConfig 구조체, JSON 파싱(ArduinoJson)
│   ├── config/LampConfig.h          # 구조체 + DEFAULT (스키마 패키지와 수동 동기화)
│   ├── io/Sensors.{h,cpp}           # 디바운스, PIR 쿨다운, mock 모드
│   ├── io/Actuators.{h,cpp}         # ESP32Servo ×2, LED(FastLED 또는 LEDC), OLED(Adafruit_SSD1306)
│   ├── logic/StateMachine.{h,cpp}   # §3.4
│   ├── logic/MotionPlayer.{h,cpp}   # §3.3 프리미티브 → 키프레임 보간
│   └── comm/SerialProtocol.{h,cpp}  # §4.2 NDJSON
├── test/                   # PlatformIO native 테스트: MotionPlayer를 호스트에서 빌드해 벡터 비교
└── README.md
```

라이브러리(버전 고정): ArduinoJson 7.x, ESP32Servo, Adafruit SSD1306 + GFX, FastLED(WS2812 선택 시).

---

## 8. 에러 처리

| 상황 | 처리 |
|------|------|
| AI 출력 스키마 위반 | 1회 재시도 → 폴백 DEFAULT_CONFIG + 사용자에게 "기본 설정으로 시작합니다" |
| Web Serial 미지원/권한 거부 | Apply 비활성 + 안내(Chrome 데스크톱, USB 연결) |
| `setConfig` 응답 없음 3 s | 재전송 1회 → 실패 표시, 디바이스 재연결 버튼 |
| 펌웨어 JSON 파싱 실패 | `{"ok":false,"error":"parse"}`, 기존 Config 유지 |
| NVS 손상/빈 값 | DEFAULT 로드 후 `evt:log warn` |
| 서보 범위 초과 각도 | 0..180 클램프, 캘리브레이션 UI에서도 클램프 |
| 동작 중 전원 불안정(브라운아웃) | 서보 전원 분리로 예방, 재부팅 시 IDLE 복귀 |

---

## 9. 보안·안전

- API 키는 서버 환경변수만, 클라이언트 번들에 노출 금지. `/api/plan`은 팀 로컬 사용 전제이나 배포 시 간단한 rate limit 🟦.
- 서보 전류로 인한 USB 포트 손상 방지: 외부 전원 필수.
- PIR·리드 스위치는 개인 데이터 아님. 카메라·마이크 없음.

---

## 10. 테스트 계획

| 종류 | 대상 | 도구 |
|------|------|------|
| Unit | lamp-schema 검증/기본값, behavior-engine 타임라인 | Vitest |
| Contract | 9개 테스트 벡터를 TS 엔진과 펌웨어 native 빌드가 모두 통과 | Vitest + `pio test -e native` |
| Integration | `/api/plan` 모킹 응답 → 검증 → store | Vitest |
| HW-in-loop | mock 모드로 시나리오 주입 → 시리얼 키프레임 로그 비교 | 스크립트 `tools/hil-check.ts` |
| E2E(선택) | /chat → /apply 플로우 | Playwright |
| 리허설 | 실물 10회 연속 3A/3B/4 | 체크리스트 `docs/04-report/rehearsal.md` |

핵심 케이스 (§3.2 프리셋과 1:1):
- [ ] `ITEM_MISSING_KEYS`: keys remaining → pointing(slots[keys]) + OLED "Missing: Keys", MISSING 유지
- [ ] `DOOR_OPEN_WARNING`: … → 문 열림 → shaking + blink → IDLE
- [ ] `ALL_PACKED`: 전부 taken → user 방향 nodding ×2 → IDLE
- [ ] `PICKUP_DURING_ALERT`: 알림 중 keys 집음(스위치 풀림) → 즉시 ALL_READY
- [ ] `TWO_MISSING_REPEAT`: remaining 2개 → 1순위 가리킴, 재알림 시 2순위
- [ ] PIR 쿨다운 내 재트리거 무시, presenceTimeout 후 IDLE
- [ ] 재부팅 후 Config 유지, `arm:false`에서 전이 없음

---

## 11. 클린 아키텍처 (apps/web)

| Layer | 위치 |
|-------|------|
| Presentation | `src/app/{chat,customize,simulate,apply}`, `src/features/*/components` |
| Application | `src/features/*/hooks`, `src/store/` |
| Domain | `packages/lamp-schema`, `packages/behavior-engine` (순수 TS, 브라우저 API 의존 없음) |
| Infrastructure | `src/lib/transport/*`, `src/app/api/plan/route.ts`, `src/lib/anthropic.ts` |

규칙: Domain 패키지는 React·DOM·Node API를 import하지 않는다 (펌웨어 규칙과 1:1 대응 유지 목적).

### 11.1 결정 기록 (엔진·펌웨어 공통 규칙)

| ID | 날짜 | 결정 | 근거·위치 |
|----|------|------|-----------|
| D1 | 2026-11-10 | **IDLE 진입 시 동작 절단.** 어떤 상태에서든 IDLE로 들어가는 틱에 재생 중인 모션을 끊고, 그 틱의 자세·LED에서 rest 자세와 `idle.ledBrightness`로 400 ms(ease-in-out) 복귀한다. `oledText`는 IDLE 진입 틱부터 비운다. 주로 MISSING 중 presence timeout(사람이 물건 없이 떠남)에서 일어난다. | §1.2 "항상 안전 상태로 복귀". 엔진 `buildReturnToRest()`, 시나리오 `PRESENCE_TIMEOUT_MID_MOTION`, `packages/lamp-schema/vectors/README.md` 규칙 1 |
| D2 | 2026-11-10 | **진동은 완전한 사이클 단위로 자른다.** nodding/shaking은 `min(repeat, floor(durationMs / cycleMs))`회만 재생해 사이클 중간에서 튀지 않는다. 한 사이클도 안 들어가면 사이클 길이를 `durationMs`로 줄인 1회를 재생한다. | §3.3 "반복 수가 durationMs를 초과하면 잘린다"의 해석. 엔진 `wholeCycles()`, vectors README 규칙 2 |

**미결 (팀 결정 필요)**

- Q1. DOOR_WARNING 재생 중 남은 물건을 모두 집으면(remaining → 0) ALL_READY로 가는가, 경고를 끝까지 재생하고 IDLE로 가는가? 현재 엔진은 후자(§3.4 "1회는 끝까지 재생").
- Q2. 부팅할 때 문이 이미 열려 있거나 물건이 받침판에 있으면 어떻게 하는가? 현재 엔진은 PIR·문 입력의 이전 값을 `false`로 시작하므로, 부팅 시 이미 열린 문은 첫 틱에 상승 에지로 처리되어 물건이 남아 있으면 바로 DOOR_WARNING이 된다(이미 HIGH인 PIR도 같은 방식으로 CHECKING). 펌웨어(Plan 4)에서 의도된 동작인지 결정해 엔진에 반영한다.

---

## 12. 코딩 컨벤션

- TS: strict, ESLint + Prettier, 컴포넌트 PascalCase, 훅 `useXxx`, 상수 UPPER_SNAKE.
- 시간 단위는 항상 `Ms` 접미사, 각도는 `Deg` 접미사 또는 주석.
- C++: `PascalCase` 클래스, `camelCase` 함수, 멤버 `m_` 접두 없이 `trailing_`. 20 ms 틱 안에서 블로킹 `delay()` 금지.
- 커밋: Conventional Commits (`feat(fw): ...`, `feat(web): ...`, `feat(schema): ...`).
- 환경변수: `ANTHROPIC_API_KEY`(서버), `NEXT_PUBLIC_DEFAULT_TRANSPORT=serial|http`.

---

## 13. 구현 순서

1. [ ] `packages/lamp-schema`: zod 스키마, DEFAULT_CONFIG, JSON Schema 생성, 시나리오 프리셋, 테스트 벡터 3개(1차)
2. [ ] `packages/behavior-engine`: 프리미티브 3종 + `buildTimeline()` + 벡터 테스트
3. [ ] `firmware`: 스캐폴딩, SerialProtocol + ConfigStore(ping/setConfig/getConfig) → 브레드보드 전 단계
4. [ ] `apps/web`: 스캐폴딩, store, `/customize`(가장 단순) → `/simulate`(R3F) → `/chat`(API) → `/apply`(Web Serial)
5. [ ] `firmware`: Sensors(mock 모드 우선) → StateMachine → MotionPlayer → Actuators(부품 도착 후)
6. [ ] 통합: 테스트 벡터 양쪽 통과 → 실물 end-to-end
7. [ ] 캘리브레이션 UI, 리허설, Stretch

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 0.1 | 2026-11-09 | 초안 | Claude |
| 0.2 | 2026-11-10 | §11 라우트를 실제 구조로, §3.4 MISSING 재알림 사이 rest 복귀로 정정, §11.1 결정 D1·D2와 미결 Q1·Q2 추가 | Claude |
