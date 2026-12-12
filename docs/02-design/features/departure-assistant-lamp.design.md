# Personal Departure Assistant Lamp — 설계서 (Design)

> **Summary**: AI 채팅 → 설정 → 3D 시뮬레이션 → ESP32 램프를 관통하는 단일 설정 객체(LampConfig)와, 시뮬레이션·펌웨어가 공유하는 동작 규칙(BehaviorTimeline), 디바이스 상태 머신·통신 프로토콜·핀맵을 정의한다.
>
> **Project**: Personal Departure Assistant Lamp (Team 전류애)
> **Version**: 0.6.0
> **Author**: Claude (팀 기획 자료 기반)
> **Date**: 2026-11-21
> **Status**: Draft (0.8 개정: 첫 방문 빈 상태·게임식 비추기 튜토리얼(D8) 추가, 팀 승인 대기)
> **UI 기준**: Figma `출발 도우미 램프 · Product UX / Prototype` — 대응표 [ui/figma-wireframe-map.md](../ui/figma-wireframe-map.md)
> **Gap 분석**: [departure-assistant-lamp.analysis.md](../../03-analysis/departure-assistant-lamp.analysis.md) (Foundation 완료 시점, 전체 68 % / Foundation 범위 92 %)
> **Planning Doc**: [departure-assistant-lamp.plan.md](../../01-plan/features/departure-assistant-lamp.plan.md)

표기: 🟦 = Claude 제안(팀이 바꿀 수 있음). 표기 없는 것은 팀 자료에서 온 결정.

---

## 1. 개요

### 1.1 설계 목표

1. **하나의 계약**: `LampConfig` 하나가 채팅 출력 → UI 상태 → 시뮬레이션 입력 → 펌웨어 저장값으로 그대로 흐른다. 변환 계층이 없다.
2. **시뮬 = 실물**: 동작 규칙을 자연어 스펙 + 테스트 벡터로 한 곳에 정의하고, TS 엔진과 C++ 펌웨어가 같은 벡터를 통과한다.
3. **오프라인 시연 가능**: AI 제안과 공개 체험(§1.3) 이외의 모든 단계는 인터넷 없이 동작.
4. **4주 안에 끝나는 단순함**: 서버 DB 고민중 / 전송은 USB 시리얼. 계정은 **소유자 로그인 하나**만 둔다(§1.3, 0.3 개정으로 "계정 없음"에서 완화).
5. **공개 체험, 실물은 소유자만** (0.3 신규 🟦): QR·주소로 들어온 누구나 채팅으로 가상 램프를 조절해 볼 수 있다. 실물 램프에 설정을 보내는 것은 소유자 계정으로 로그인한 사용자만 할 수 있다.

### 1.2 설계 원칙

- 스키마 먼저, 구현은 뒤에. 스키마 변경은 PR + 전원 리뷰.
- 펌웨어는 "타임라인 재생기"가 아니라 "같은 규칙의 독립 구현"이다 (ESP32가 혼자 판단해야 하므로). 대신 규칙을 아주 단순하게 유지한다.
- 모든 시간 상수·각도는 Config에 있거나 캘리브레이션 값이다. 하드코딩 금지.
- 디바이스는 항상 안전 상태(대기 자세, LED 약함)로 복귀한다.
- 서보 자세는 불연속으로 뛰지 않는다. 어떤 전이에서도 현재 자세에서 목표 자세로 400 ms 이상에 걸쳐 이동한다(§11.1 D1·D3).

### 1.3 접근 모드 (0.3 신규 🟦)

| 모드 | 진입 | 할 수 있는 것 | 할 수 없는 것 | 상태 저장 |
|------|------|---------------|---------------|-----------|
| **공개 체험** (visitor) | QR 코드 또는 배포 주소. 로그인 없음 | `/chat`에서 AI 제안 받기, `/customize` 조절, `/simulate`에서 가상 램프 재생 | `/apply` 진입, 실물 전송 | 페이지 메모리만 (서버·`localStorage`에 남기지 않음, 새로고침하면 초기화. 2026-12-12) |
| **소유자** (owner) | 소유자 로그인(§4.4) | 위 전부 + `/apply`에서 USB로 연결된 실물 램프에 설정 전송·arm·캘리브레이션 | — | 위와 동일 + 실물 램프 NVS |

- 실물 램프는 **USB Web Serial**로만 제어하므로, 로그인과 무관하게 램프가 꽂힌 컴퓨터에서만 전송이 된다. 로그인은 "그 컴퓨터를 공개 자리에 두어도 아무나 Apply를 못 누르게" 하는 두 번째 자물쇠다.
- 방문자가 자기 폰에서 실물까지 움직이는 원격 제어(ESP32 Wi-Fi + 중계)는 Stretch로 남긴다. 이번 마감 범위 밖.
- 공개 `/api/plan`은 비용 폭주를 막기 위해 IP별 rate limit과 일일 상한을 둔다(§9).

---

## 2. 아키텍처

### 2.1 컴포넌트 다이어그램

```
┌──────────────────────────── apps/web (Next.js) ────────────────────────────┐
│                                                                            │
│  /chat ──▶ /customize ──▶ /simulate ──▶ [소유자 로그인] ──▶ /apply         │
│    │           │              │                               │            │
│    │     Zustand store: { config: LampConfig, chat, device }  │            │
│    │           │              │                               │            │
│  POST /api/plan        behavior-engine                  DeviceTransport     │
│  (LLM tool use,        (TS) ─▶ Timeline                 ├─ WebSerial (기본) │
│   공급자 미정 §4.1)         │                             └─ Http (Stretch)  │
│    │ rate limit             ▼                                 │            │
│    ▼                   R3F LampModel (Blender glTF, §5.6)     │ NDJSON/USB │
│  lamp-schema (zod)                                            │            │
└───────────────────────────────────────────────────────────────┼────────────┘
                                                     ▼
┌──────────────────────── firmware/lamp-esp32 (PlatformIO) ──────────────────┐
│  SerialProtocol ─▶ ConfigStore(NVS) ─▶ StateMachine ─▶ MotionPlayer        │
│       ▲                                   ▲               │                 │
│  Sensors: PIR · SW×3 · Reed ──────────────┘        Servo(pan,tilt) · LED · OLED │
└────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 데이터 흐름

```
자연어 ─▶ LLM(tool: propose_lamp_plan, 공급자 미정) ─▶ LampConfig(검증) ─▶ store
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
| apps/web/api/plan | LLM SDK (공급자 결정 후 확정. Claude API 연결은 2026-11-10 보류, §4.1) | AI 제안 |
| apps/web | `@react-three/fiber`, `@react-three/drei` (`useGLTF`) | 3D 시뮬레이션 (§5.6) |
| apps/web | 소유자 인증 라이브러리 (§4.4에서 선택) | `/apply` 보호 |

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
  label: string;          // UI 표시명 (언어 자유), 1..12자 (펌웨어 버퍼 12×3 B + NUL = 40 B)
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
  durationMs: number;     // 500..10000, 20의 배수. 이 동작 1회의 전체 길이 (유일한 길이 정의. 기획의 "5 sec" = 5000)
  led: { brightness: number /*0..100*/; pattern: LedPattern };
  showReasonOnOled: boolean;
}

export interface LampConfig {
  schemaVersion: 1;
  name: string;                    // "My Custom Setting", 1..20자 (펌웨어 버퍼 20×3 B + NUL = 64 B)
  items: ItemSlot[];               // 우선순위 순서 (index 0 = 1순위). 길이 1..3
  behaviors: {
    missingItem: BehaviorSpec;     // 상태 3B — 기본 pointing
    allReady: BehaviorSpec;        // 상태 3A — 기본 nodding
    doorWarning: BehaviorSpec;     // 상태 4  — 기본 shaking
  };
  timing: {
    // timing.*Ms는 모두 20의 배수 (20 ms 틱 격자에 정렬, 벡터 비교 오차 방지)
    checkDelayMs: number;          // PIR 감지 후 물건 확인까지 대기 (기본 200, 0..3000)
    repeatIntervalMs: number;      // MISSING 유지 중 재알림 간격, 동작 시작 기준 ("15 sec" → 15000, 1000..120000)
    presenceTimeoutMs: number;     // 마지막 PIR HIGH 이후 이 시간 동안 무신호면 IDLE 복귀 (기본 20000, 1000..300000)
    pirCooldownMs: number;         // IDLE에서 재트리거 억제 (기본 3000, 0..60000)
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

프리셋 (페르소나 이미지의 3개 시나리오 + 테스트용 4종). 구현: `packages/lamp-schema/src/scenario.ts`.

| id | initialRemaining | events | endMs | 기대 상태 흐름 |
|----|------------------|--------|:-----:|----------------|
| `ITEM_MISSING_KEYS` | `[false, true, false]` (keys만 남음) | pir on @500 | 8000 | IDLE → CHECKING → MISSING(keys) |
| `ALL_PACKED` | `[false, false, false]` | pir on @500, pir off @3000 | 6000 | IDLE → CHECKING → ALL_READY → IDLE |
| `DOOR_OPEN_WARNING` | `[false, true, false]` | pir on @500, door open @4000 | 12000 | … → MISSING → DOOR_WARNING → IDLE |
| `PICKUP_DURING_ALERT` (테스트용) | `[false, true, false]` | pir on @500, switch 1 remaining=false @2500 | 8000 | MISSING → ALL_READY → IDLE |
| `TWO_MISSING_REPEAT` (테스트용) | `[true, true, false]` | pir on @500 (presence 유지) | 24000 | MISSING(1순위) → 재알림 시 MISSING(2순위) |
| `PRESENCE_TIMEOUT_MID_MOTION` (테스트용) | `[false, true, false]` | pir on @500, pir off @1000 | 24000 | MISSING → 재알림(15700) 재생 중 20980에 presence timeout → IDLE (결정 D1) |
| `PARTIAL_PICKUP_DURING_ALERT` (테스트용, 0.3 신규 🟦) | `[true, true, false]` | pir on @500, switch 0 remaining=false @2500 | 12000 | MISSING(wallet) → 2500에 gaze 대상 갱신 → MISSING(keys) (결정 D4) |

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

모든 모션은 먼저 400 ms(ease-in-out) 동안 **현재 자세에서** gaze 자세로 이동한 뒤 본 동작을 한다. 그래서 missingItem에 nodding을 고르면 "물건을 보며 끄덕"(페르소나 Style 2)이 된다. 시작 자세는 직전 틱의 자세다. rest에서 시작하든, 재생 중이던 다른 모션을 선점해 그 자세에서 시작하든 같은 규칙이다(§11.1 결정 D3 🟦).

모션 프리미티브 (기준값 medium, gaze 이동 400 ms 이후부터):

- **pointing**: gaze 자세 홀드. `repeat>1`이면 홀드 중 1000 ms 간격으로 `repeat-1`회 tilt를 "두드림"(200 ms). 두드림은 gaze에서 `down` 방향(sign(down−rest))으로 8° 갔다 돌아오는 **한 방향 반사인파**다(0.2에서는 ±8°라고 썼으나 구현 기준으로 통일 🟦). 간격은 속도 배율로 나눈다. `durationMs` 끝까지.
- **nodding**: tilt gaze → gaze + 20°·sign(down−rest) → gaze, 1사이클 600 ms, `repeat`회. pan은 gaze 유지.
- **shaking**: pan gaze → gaze+25° → gaze−25° → gaze 사인파(gaze에서 시작해 gaze로 끝남), 반사이클 250 ms, `repeat` 왕복. tilt는 gaze 유지.
- **none**: 서보는 gaze 자세만, LED·OLED만 변함.
- 본 동작이 `durationMs` 안에 끝나면 남은 시간은 gaze 자세로 홀드. 반복 수가 `durationMs`를 초과하면 잘린다(끄덕·흔들기는 완전한 사이클 단위로, §11 결정 D2).
- 동작 종료(return) : 400 ms 동안 ease-in-out으로 rest 자세·`idle.ledBrightness`로 복귀. OLED는 **상태가 IDLE/ALL_READY로 바뀔 때만** 클리어하고, MISSING 유지 중 재알림 사이에는 누락 목록을 계속 표시한다.

LED 패턴: `steady` 고정, `pulse` 1.2 s 주기 코사인(최대 밝기에서 시작, 최소 20%), `blink` 300 ms on/off(high는 150 ms). LED 변화는 gaze 이동과 동시에(t=0) 시작한다 — "경고 시작" 측정 기준은 이 LED 변화 시점이다.

OLED 텍스트: 3B/4에서 `showReasonOnOled`이면 1행 "Missing:", 2행 이후 remaining 물건의 `oledLabel`을 우선순위 순으로. 3A는 `allReady.showReasonOnOled`이면 "All set!", 아니면 빈 화면.

**remaining 물건이 둘 이상이면** gaze는 우선순위가 가장 높은 것, OLED는 전부. 재알림마다 gaze 대상을 "마지막으로 본 물건의 다음 remaining"으로 순환 🟦 (목록이 줄어도 건너뜀·반복 없음).

테스트 벡터: `packages/lamp-schema/vectors/*.json` — `{id, config, scenario, tolerance: {angleDeg: 2, timeMs: 40}, expected: {stateTransitions: [{tMs, state, remaining}], keyframes: Keyframe[]}}`. 키프레임 표본은 500 ms 간격 + 모든 상태 전이 시각 + (동작 중 IDLE 진입이면) 진입 + 200 ms. 현재 12개 = 9개(3 모션 × 시나리오 3종) + 테스트용 시나리오 3종(`PICKUP_DURING_ALERT`, `TWO_MISSING_REPEAT`, `PRESENCE_TIMEOUT_MID_MOTION`). 0.3에서 `PARTIAL_PICKUP_DURING_ALERT`와 선점 벡터가 추가되어 13개 이상이 된다. 규칙 전문은 `packages/lamp-schema/vectors/README.md`. 펌웨어는 `mock` 모드에서 같은 이벤트를 주입받고 `evt:state`/`evt:keyframe`을 내보내 비교한다.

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
- **MISSING**은 지속 상태: 첫 알림 재생 → 동작 종료 후 rest 자세로 복귀(§3.3 return, OLED 누락 목록은 유지) → 마지막 알림 시작으로부터 `max(repeatIntervalMs, 400 + durationMs + 400)` 후 재알림(gaze 대상 순환). `max`는 알림이 끝나기 전에 다음 알림이 시작되는 일을 막는다(🟦, 엔진 `behaviorTotalMs`). 마지막 PIR HIGH 이후 `presenceTimeoutMs` 무신호면 IDLE 복귀(재생 중인 동작은 끊고 400 ms 안에 rest로, §11 결정 D1). PIR 센서의 자체 홀드 시간은 최소로 설정하고, 리피트 트리거 모드(H)로 둔다(§6.1).
- 알림 중 스위치가 **풀리면**(물건 집음) 즉시 재평가: remaining 0 → ALL_READY(짧은 nodding) → IDLE. remaining이 남으면 §11.1 결정 D4 🟦를 따른다: 집어 간 물건이 **현재 gaze 대상이면** 그 틱을 새 알림 시작으로 삼아 남은 1순위 물건을 향해 missingItem 동작을 처음부터 다시 재생한다(선점 규칙 D3로 현재 자세에서 이동, 재알림 타이머도 이 시각으로 리셋). gaze 대상이 아니면 OLED 목록만 갱신하고 동작은 이어간다. 어느 경우든 같은 상태(MISSING)의 `evt:state`를 다시 내보낸다(`remaining` 갱신).
- 알림 중 스위치가 **눌리면**(물건을 다시 내려놓음) remaining에 추가만 하고 전이는 없다. `evt:state`는 다시 내보낸다.
- `reed open`은 CHECKING/ALL_READY/MISSING/IDLE 어디서든 remaining ≥ 1이면 DOOR_WARNING으로 선점(preempt). remaining 0이면 무시. IDLE에서 문이 열렸는데 remaining이 있으면(PIR을 못 봤어도) 경고한다 🟦.
- 모든 접점 입력은 30 ms 디바운스. PIR은 IDLE에서만 `pirCooldownMs` 적용.
- `armed=false`(시연용 disarm, §4.2)이면 센서를 읽되 전이하지 않는다.

---

## 4. 인터페이스 명세

### 4.1 웹 API

| Method | Path | 설명 | Auth |
|--------|------|------|------|
| POST | `/api/plan` | 대화 이력 + 현재 config → 어시스턴트 메시지 + (있으면) 새 LampConfig | 없음(공개). IP별 rate limit + 일일 상한(§9) |
| * | `/api/auth/*` | 소유자 로그인·로그아웃·세션 (§4.4) | — |
| GET | `/apply` (페이지) | 실물 전송 화면 | 소유자 세션 필수. 없으면 로그인 화면으로 |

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
구현: 요청·응답 계약(위)과 도구 스키마는 공급자와 무관하게 고정한다. 시스템 프롬프트에 역할·제약(슬롯 3개, 모션 3종, 단위 ms, `oledLabel`은 ASCII), 도구 `propose_lamp_plan`의 입력 스키마는 `packages/lamp-schema/schema/lamp-plan-input.schema.json` — **calibration은 도구 스키마에 없다**(§3.1). 서버는 도구 입력을 zod로 검증 → `currentConfig.calibration ?? DEFAULT.calibration`과 병합(`mergePlanIntoConfig`) → 전체 LampConfig를 다시 검증해 반환. 검증 실패 시 에러를 모델에 돌려 1회 재시도; 그래도 실패면 `DEFAULT_CONFIG` + 안내 문구. 대화 언어는 §5.4의 결정을 따른다.

**LLM 공급자 (2026-11-21 결정, §11.1 D5)**: Claude Messages API(`@anthropic-ai/sdk`), 기본 모델 `claude-opus-5-5`(`LLM_MODEL`로 변경), 어댑터 `src/lib/llm/claude.ts`. 도구 `propose_lamp_plan`(입력 스키마 = `lamp-plan-input.schema.json`, `tool_choice: auto`), `output_config.effort: medium`, 서버 측 폴백(`fallbacks: 'default'`). 거절(`stop_reason: refusal`)·도구 미호출은 config 없이 메시지만 돌려주고, 검증 실패는 파이프라인이 1회 재시도 후 `DEFAULT_CONFIG` 폴백. 키 미설정 시 502 + 폴백. `LLM_PROVIDER=stub`(기본)은 규칙 기반 스텁 유지.

**Codex CLI(2026-11-22, D7)**: `src/lib/llm/codex.ts`가 서버에서 `codex exec`를 자식 프로세스로 실행해 ChatGPT 구독(Codex 로그인)으로 GPT(기본 `gpt-6.2-astra`)를 쓴다. 키 없음. 도구 호출 대신 `--output-schema`로 `{assistantMessage, planInput|null}` JSON을 강제하고, 읽기 전용 샌드박스·임시 빈 폴더·`--ephemeral`로 저장소와 세션 기록을 보호한다. 호출당 10~20초, 서버 로컬 전용(배포 환경에는 codex가 없다). 프롬프트 규칙 변경(모든 공급자 공통): items에는 사용자가 **말한 물건만** 넣고 기본 물건을 자동으로 채우지 않는다. 스텁도 동일.

**무료 대안(2026-11-21, D6)**: OpenAI 호환 어댑터 `src/lib/llm/openaiCompat.ts`로 Gemini(`gemini-3.1-flash-lite`, 예비 `gemini-3-flash-preview`, 429/5xx 시 전환)와 Ollama(`qwen3:8b`, 로컬 전용, `<think>` 제거)를 지원한다. 요청·응답 계약과 도구 스키마는 동일.

에러: `400` 입력 스키마 위반, `429` rate limit 초과(공개 모드), `502` 모델 호출 실패(폴백 config 포함), `500` 기타.

### 4.2 디바이스 프로토콜 (NDJSON over Serial, 115200 8N1) 🟦

웹 → 디바이스 (한 줄 = 한 JSON):

| cmd | payload | 응답 |
|-----|---------|------|
| `ping` | — | `{"ok":true,"cmd":"ping","fw":"0.1.0","schemaVersion":1}` |
| `setConfig` | `{"config": LampConfig}` | `{"ok":true,"cmd":"setConfig","persisted":true}`. NVS 저장에 실패해도 RAM에는 적용하고 `{"ok":true,"cmd":"setConfig","persisted":false,"warning":"nvs_save_failed"}`. 검증 실패는 `{"ok":false,"cmd":"setConfig","error":"..."}` (기존 Config 유지) |
| `getConfig` | — | `{"ok":true,"cmd":"getConfig","config":{...}}` |
| `test` | `{"motion":"nodding","intensity":"medium","repeat":2}` | 즉시 1회 재생, `{"ok":true}` |
| `setServo` | `{"pan":90,"tilt":60}` | 캘리브레이션용 직접 제어 |
| `mock` | `{"pir":true,"remaining":[false,true,false],"door":false}` | 테스트 모드에서 센서 대체 (remaining 의미는 §3.0) |
| `mode` | `{"mode":"live"\|"mock"}` | 센서 소스 전환 |
| `arm` | `{"armed":true\|false}` | 시연용. false면 센서를 읽되 상태 전이를 멈춤 (조작자가 PIR 범위 안에 있을 때) |
| `getSensors` 🟦 0.4 | — | `{"ok":true,"cmd":"getSensors","pir":false,"remaining":[true,true,true],"door":false,"state":"IDLE"}`. 웹 "센서·동작 점검" 화면용 스냅샷. `remaining[i]` = switchIndex i의 스위치 눌림(§3.0). 값을 아직 못 읽었으면 필드를 `null`로 보낸다(웹은 `null`을 OFF나 완료로 해석하지 않는다) |

디바이스 → 웹 (비요청 이벤트):

```json
{"evt":"boot","fw":"0.1.0","configLoaded":true}
{"evt":"state","state":"MISSING","remaining":["keys"],"tMs":123456}
{"evt":"keyframe","tMs":123480,"pan":120,"tilt":55,"led":80}   // mock 모드에서만, 테스트 벡터 비교용 (§3.3과 동일 필드)
{"evt":"sensors","pir":true,"remaining":[false,true,true],"door":false,"tMs":123500}  // 🟦 0.4: 원시 입력이 바뀔 때마다(디바운스 후), 점검 화면 실시간 표시용
{"evt":"log","level":"info","msg":"config saved"}
```

`getSensors`/`evt:sensors`는 0.4에서 추가된 계약이다(Figma 12 "센서·동작 점검" 화면). 펌웨어 구현은 Plan 4, 웹은 `MockTransport`가 먼저 낸다.

공통 응답 규칙:
- JSON 파싱 실패: `{"ok":false,"error":"parse"}` (`cmd`를 알 수 없으므로 생략). 현재 펌웨어는 `"invalid JSON"`을 보내므로 `"parse"`로 맞춘다(gap 분석 R2).
- 알 수 없는 명령: `{"ok":false,"cmd":"<받은 cmd>","error":"unknown cmd"}`.
- 4096 B를 넘는 줄: 버리고 `{"evt":"log","level":"warn","msg":"line too long"}`.
- 부팅 시 NVS에 유효한 Config가 없으면 DEFAULT를 쓰고 `{"evt":"log","level":"warn","msg":"nvs_load_failed_using_defaults"}`를 `evt:boot`(`configLoaded:false`) 뒤에 보낸다.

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

### 4.4 소유자 인증 (0.3 신규 🟦)

목표는 "공개 자리에 둔 노트북에서 아무나 Apply를 못 누르게"다. 사용자 DB는 두지 않는다.

| 방식 | 내용 | 장단점 |
|------|------|--------|
| **A. 소유자 비밀번호 (권장)** | 환경변수 `OWNER_PASSWORD_HASH`(bcrypt) 하나. `/api/auth/login`이 비밀번호를 비교하고 서명된 HttpOnly 쿠키(`lamp_owner`, 12 h)를 발급. `middleware.ts`가 `/apply`와 `/api/auth/logout`을 보호 | 구현 반나절, 외부 서비스 없음. 계정은 사실상 1개 |
| B. Auth.js + Google 로그인 | `AUTH_SECRET`, Google OAuth 클라이언트. 허용 이메일 목록을 환경변수 `OWNER_EMAILS`로 | 팀원 여러 명이 각자 로그인 가능. OAuth 콘솔 설정 1~2시간, 배포 도메인 고정 필요 |

0.3 기준 A를 채택한다. 팀원이 각자 계정으로 들어가야 하면 B로 바꾸되 라우트 보호 방식은 같다(Next.js 16에서는 `middleware.ts` 대신 `src/proxy.ts`). 로그인 상태는 상단 바의 연결 상태 배지 옆에 "소유자" 배지(Figma `Header` 컴포넌트 Visitor/Owner 상태)로 표시하고, 방문자가 `/apply`로 가면 "실물 램프 전송은 소유자만 할 수 있어요" 안내 + 로그인 버튼을 보여 준다.

---

## 5. UI/UX 설계

### 5.1 화면 구조 (0.4: Figma 와이어프레임 기준, 4공간 + 사이드바)

기획 보드의 7단계 스테퍼는 폐기하고, 팀 Figma 와이어프레임의 정보 구조를 따른다. 좌측 224 px 사이드바(홈 · 대화창 · 설정 · 미리보기)와 상단 바(화면 제목 "나의 현관", 연결 상태 배지 "시뮬레이션 모드 · 기기 연결 안 됨" / "램프 연결됨", 소유자 배지)가 모든 화면에 고정된다. 태블릿 768은 1열 + 하단 내비게이션, 모바일 390은 하단 탭 고정 + Bottom Sheet(breakpoint 1024 / 600 px).

| 사이드바 | 라우트 | 내용 (Figma 로우파이 번호) |
|----------|--------|-----------------------------|
| 홈 | `/` | 가상 램프 미리보기(상단, `LampScene`이 `ITEM_MISSING_KEYS`를 반복 재생, 확대 버튼 → `/simulate`) + "챙길 물건" 카드(저장된 우선순위 1~3, "준비 항목 변경" → `/customize/items`) + 하단 AI 채팅(대화가 쌓이면 전체 확장) (01, 01A, 01C, 01D) |
| 대화창 | `/chat` | 좌 "설정 요청"(입력, 추천받기, 입력 예시, 직접 설정하기) / 우 "추천 설정"(안내 순서 · 움직임 · 재알림 요약, "이 설정 적용" = 저장) (02) |
| 설정 | `/customize` | 허브: 준비할 물건 · 세부 설정 · 램프 연결 · AI 대화 설정 카드 + "전체 설정 확인" (03, 03A) |
| | `/customize/items` | 물건 3개: 알림 받기 토글(`enabled`), 이름·받침판 수정(`label`, `oledLabel`, `switchIndex`), ↑↓ 버튼으로 안내 순서(`items` 순서). 취소 / 저장하고 설정 메인화면으로 (04) |
| | `/customize/detail` | 탭 4개: 알림 동작(상황 3개 토글 + 움직임 스타일 부드럽게·기본·또렷하게) · 조명 · 속도와 반복 · 물건 방향. 취소 / 저장 (05 ×4) |
| | `/customize/summary` | 전체 설정 확인(읽기 전용 요약, 각 절로 가는 수정 버튼) (03A) |
| 미리보기 | `/simulate` | 가상 램프 + "상황 테스트" 버튼(접근 감지 · 열쇠 누락 · 열쇠 챙기기 · 모두 챙김 · 문 열림 경고 · 대기로 초기화) + 일시정지 · 확대 · 회전 + 설정 수정 / 설정 저장. 프리셋 시나리오 재생도 유지(Plan 3) (13, 13A) — Plan 3 1차 구현(프리미티브 모델) |
| (설정 > 램프 연결) | `/apply` | 단계 UI: 1 램프 연결 → 2 기기 인식 → 3 설정 전송(전송 전 확인) → 4 전송 완료 → 5 센서·동작 점검(사람 감지 · 받침판 1~3 · 문 센서 · 현재 동작 + 동작 테스트 가리키기·끄덕이기·흔들기 + 시연 준비 arm). 라우트는 하나, 단계는 상태로 전환 (08~12) |
| | `/login` | 소유자 안내 + 비밀번호 (하이파이 auth) |

모든 라우트가 같은 Zustand store를 읽는다.

**저장 모델 (0.4, Figma IA "draft → savedLocal → appliedDevice")**: store는 `draft`(편집 중)와 `config`(저장본)를 나눠 둔다. 보관소는 페이지 수명 메모리(`lampStorage`)다: 화면 이동 중에는 유지되고 **새로고침·탭 닫기면 설정·대화·튜토리얼이 모두 초기화**된다(2026-12-12 결정, 공개 데모에서 이전 방문자 설정이 남지 않게. FR-12의 `localStorage` 보관은 폐기). 설정 화면은 `draft`를 편집하고 "저장"이 `draft → config`, "취소"가 `config → draft`다. 저장하지 않고 다른 화면으로 가려 하면 "계속 수정 / 변경 버리기" 확인창을 띄운다. 채팅의 "이 설정 적용"은 바로 저장이다. `/apply` 전송 성공 시 디바이스 store에 `appliedConfig`를 기록해, 저장본과 다르면 상단 배지에 "기기와 다름"을 표시한다. 연결 전에는 센서 실측 자리에 "연결 후 확인"을 쓴다.

접근 모드(§1.3)에 따른 차이:
- 방문자: 홈 · 대화창 · 설정 · 미리보기 전부. 설정 허브의 "램프 연결"과 `/apply`는 안내 + 로그인.
- 소유자: 전부. `/apply`에 디바이스 연결 · 전송 · arm · 센서 점검, `/customize/detail`의 물건 방향 탭에서 연결 시 `setServo` 라이브 미리보기.
- 모바일: 설정 · 체험은 그대로, `/apply`는 "PC에서 적용해 주세요" 안내(Web Serial은 데스크톱 Chrome/Edge).
- 진입 경로: 배포 주소의 QR 코드를 램프 옆 안내판에 둔다. 첫 화면은 홈이며 첫 방문이면 채팅 영역에 안내 문구("오늘은 어떤 걸 챙겨드릴까요? 자주 잊는 물건을 말해 주세요")를 보여 준다.
- 첫 방문은 저장된 설정이 없는 상태로 시작한다(스토어 `config: null`). 들어오자마자 환영 팝업(모달)이 네 단계(물건 말하기 → 추천 적용 → 미리보기 → 램프 적용)를 보여 주고 "시작하기"로 대화창에 보낸다. 이후 게임 튜토리얼처럼 화면 전체를 어둡게 가리고 지금 눌러야 할 요소(입력창·추천 카드·미리보기·메뉴 링크)만 밝게 비추며, 코치 카드는 화면 중앙에 뜬다(대상과 겹치면 비켜 선다). "다음" 버튼은 없고, 추천이 도착·적용·재생·전송이라는 실제 행동이 일어나야 다음 단계로 넘어간다. 4단계는 램프가 없으면 "여기서 마치기"로 끝낼 수 있고, 건너뛰기/다시 보기가 있다. 설정이 없을 때 AI에는 '현재 설정: 없음'을 보내고 폴백 기본 설정을 쓰지 않는다.
- 챗과 시뮬레이션의 결합 🟦: 홈 상단 미리보기 캔버스(`LampScene` 재사용, 기본 시나리오 `ITEM_MISSING_KEYS`)가 그 역할을 한다. `/chat`의 추천 설정에는 "미리보기" 링크로 `/simulate`에 보낸다.

### 5.2 컴포넌트

Figma 04 Design System의 컴포넌트 15종(Button, Text Field, Dropdown, Slider, Toggle, Tabs, Status Indicator, Device Connection, Item List, Simulation Controls, Toast, Navigation, Header, Bottom Sheet, Modal)과 1:1로 대응시킨다. 공용 UI 프리미티브는 `src/components/ui/`에 둔다.

| 컴포넌트 | 위치 | 책임 (Figma 컴포넌트) |
|----------|------|------------------------|
| `AppShell`, `Sidebar`, `TopBar` | `components/` | 사이드바 4항목 + 상단 바(제목, 연결 상태 배지, 소유자 배지). 모바일은 하단 탭 (Navigation Desktop/Mobile, Header Visitor/Owner, Status Indicator) |
| `UnsavedChangesDialog` | `components/` | 미저장 이탈 시 "계속 수정 / 변경 버리기" (Modal Confirm) |
| `HomePreview`, `ItemsCard` | `features/home/` | 홈 상단 미리보기(`LampScene` 반복 재생 + 상태 캡션), 챙길 물건 카드 |
| `ChatPanel`, `MessageList`, `PlanCard` | `features/chat/` | 설정 요청 입력 + 대화, 추천 설정 카드("이 설정 적용" = 저장, "직접 설정하기") |
| `SettingsHub`, `SettingsSummary` | `features/customize/` | 허브 카드 4개, 전체 설정 확인 |
| `ItemsPanel` | `features/customize/` | 물건 3행: 알림 토글, 이름·받침판 수정, ↑↓ 순서 (Item List, Toggle). 드래그 대신 버튼(접근성 핸드오프 11) |
| `DetailTabs` → `AlertBehaviorTab`, `LightTab`, `SpeedRepeatTab`, `DirectionTab` | `features/customize/` | 알림 동작(상황 토글 = `motion` ↔ `'none'`, 움직임 스타일 = `intensity`), 조명(`led`, `idle.ledBrightness`, OLED 표시), 속도와 반복(`repeat`, `durationMs`, `timing.*`), 물건 방향(`calibration`, 연결 시 `setServo` 라이브) (Tabs, Slider) |
| `SaveBar`, `ConfigIssues` | `features/customize/` | 취소 / 저장 버튼, 스키마 위반 안내 |
| `LampScene`, `LampModel` | `features/simulate/` | R3F. 1차는 프리미티브(베이스 원기둥·하박·상박·헤드 원뿔), 2차는 Blender glTF(§5.6). 받침판 3칸 + remaining 물건 + 문 1차 완료(프리미티브, WebGL 폴백). 2차 glb 완료(2026-11-25) |
| `ScenarioButtons`, `ScenarioPicker`, `PlayerControls`, `SimulatePanel` | `features/simulate/` | 상황 테스트 버튼 6개(이벤트 즉시 주입) + 프리셋 재생, 일시정지 · 확대 · 회전 (Simulation Controls) |
| `OwnerGate`, `LoginForm` | `features/auth/` | `/apply` 보호 안내, 소유자 로그인 (§4.4) |
| `ApplySteps`, `DeviceConnection`, `SensorCheck`, `DeviceStatus` | `features/apply/` | 단계 1~5, 연결 상태(Device Connection 4상태), 센서 스냅샷 + 동작 테스트 + arm, 이벤트 로그 |

### 5.3 비주얼

2026-12-07부터 팀 Figma의 **03-G Green / Quiet Intelligence** 리디자인(페이지 `220:232`)을 따른다. 아래 토큰이 이전 Calm Technology 값을 대체한다.

| 토큰 | 값 | 용도 |
|------|----|------|
| `bg` | `#F7F7F2` | 페이지 배경 |
| `surface` | `#FFFFFF` | 카드 · 패널 |
| `ink` | `#202722` | 본문 글자 |
| `muted` | `#5E6A62` | 보조 글자 |
| `line` | `#E4E7E0` | 구분선 · 테두리 |
| `accent` | `#244B38` | 주 버튼 · 선택 상태 · 토글 ON |
| `soft` | `#DCE6D9` | 보조 버튼 · 선택 배경 |
| `forest` | `#142D23` | 램프 무대 · 강조 제목 |
| `sage` | `#91AB95` | 상태 점 · 숫자 보조색 |
| `faint` | `#8C978F` | 영문 라벨 |
| `on-dark` | `#EEF2EC` | 무대 위 본문 |
| `on-dark-muted` | `#9DB3A3` | 무대 위 보조 글자 |
| `gold` | `#EACD79` | 물건 순위 · 무대 상태 |
| `warn` | `#8C5E24` | 경고 상태 |
| `error` | `#A34439` | 오류 상태 |

Tailwind 4 `@theme`에 `--color-<토큰>`으로 정의하고 클래스로만 쓴다. 글꼴은 Pretendard(`next/font`로 번들, CDN 금지), 크기 44 / 32 / 22 / 17 / 15 / 13 / 12, 간격 4 / 8 / 12 / 16 / 24 / 32 / 40 / 48, 둥근 모서리 카드 10 px · 버튼 8 px · 무대 12 px, 터치 목표 44 px 이상, 색만으로 상태를 구분하지 않는다(텍스트 · 아이콘 병행, `aria-live`). 시뮬레이션 조명은 실제 LED 밝기에 연동(spotlight intensity). 시뮬레이션 장면은 받침판 3칸을 그리고 **remaining인 물건만 받침판 위에 렌더링**한다(§3.0).

UX/UI 제작 분담 (0.4): 와이어프레임 · 하이파이 · 디자인 시스템은 **D 트랙이 Figma에서** 만들었고(파일 `xD3gnmdNWgzqWr7h8m2HmC`), 구현은 Figma MCP `get_design_context`로 화면별 참고값을 읽어 이 절의 토큰과 §5.2 컴포넌트로 옮긴다. 비주얼 마감은 **Codex(GPT-6.1) Orca 워커**가 별도 워크트리(`feat/web-ui`)에서 Figma 하이파이와 대조해 다듬는다. 동작 로직(store, 엔진 연결, 전송)은 Claude 쪽 구현 브랜치에서 하고, 한 워크트리에 구현자는 한 명만 둔다. 리뷰는 서로 교차한다.

리디자인 적용: 사이드바 248 px, 홈의 램프 무대 안 물건 목록, 하단 채팅/빠른 설정, 채팅 팝업, 설정의 우측 램프 미리보기, 추천 설정의 현재/제안 비교. 3D 원본은 유지하며 홈과 설정에서는 현관 배경을 숨긴 studio 표시를 사용한다. 조명 색상·명시적 회전 속도·단계 상승 타임라인은 현 스키마에서 지원하지 않아 기존 밝기/패턴/intensity/반복 설정으로 표현한다. 물건 방향은 기존 서보 절대각 0–180°를 사용한다.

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
5. 이 동선을 체크리스트로 만들어 `docs/04-report/rehearsal.md`에 둔다(트랙 D, gap 분석 U15·T4).

### 5.6 3D 에셋 파이프라인 (Blender → glTF → R3F, 0.3 신규 🟦)

Unity·Unreal은 쓰지 않는다. Unity WebGL은 빌드가 수십 MB라 QR로 들어온 방문자에게 느리고 React 상태·Web Serial과 잇기 어렵다. Unreal은 웹 배포가 사실상 안 된다. three.js(R3F)로도 Blender 모델을 그대로 쓸 수 있다.

**파일 두 개** (2026-12-12부터)
- `apps/web/public/models/lamp.glb`(원본 `hardware/lamp.blend`, 약 1.2 MB): 방·책상·받침판·물건·문·사람과 입장 애니메이션(`lampTimeline`). 안에 든 옛 램프(`LampRig`, `OledScreen`, `OledStand`, `OLED_*`)는 코드가 떼어낸다(`LEGACY_LAMP_NODES`).
- `apps/web/public/models/lamp-arm.glb`(팀 Blender 파일 `departure_lamp_arm` v6-2, 0.33 MB): 실제 기구와 같은 관절 팔 램프 본체. 아크릴 팔 2단, 서보 4개(`ServoBase/Shoulder/Elbow/Wrist`), 헤드 `ArmHeadShell`·`ArmLens`·`Bulb`·LED 비드 `LedBead0..11`, 아두이노+조이스틱 실드, OLED(`OledScreen`, x −0.135), 바닥까지 가는 전원선 `WallCable`. 애니메이션 없음. 원점이 `lamp.blend`와 같아(램프 `Root` z = −0.25, 받침판 z ≈ 0) 그대로 겹친다.
- `composeLampScene(lamp.glb, lamp-arm.glb)`이 둘을 한 장면으로 합친다. 램프 본체를 바꿀 때는 `lamp-arm.glb`만 교체하면 되고, 아래 뼈 이름과 발광 재질 이름만 지키면 된다.

**Blender 작업 규칙** (실제 모델 이름)
- 램프는 아마추어 `LampRig` 하나에 뼈 `Root` → `Pan` → `Tilt`. 램프 메시가 `Root`(받침·보드)/`Pan`(팔·서보)/`Tilt`(헤드·LED) 버텍스 그룹으로 스킨된다. `Pan` 뼈 로컬 Y = 수직(요), `Tilt` 뼈 로컬 X = 피치(glb에서 `Tilt` rest 회전은 X 90°이고 그 위에 더한다). 헤드 높이 0.17 m라 틸트 rest 보정은 0.2 rad(`TILT_REST_RAD`), 서보 110°에서 빛이 받침판에 닿는다.
- 받침판 `Pad0..2`(= switchIndex)와 표시 LED `PadLed0..2`(재질 이름 같음), 물건 `Item_wallet`, `Item_keys`, `Item_umbrella`(Empty + 자식 메시, three x = −0.38 / 0 / +0.38).
- 램프 빛은 **재질 이름** `Bulb`, `LedRing`, `ShadeInner`, `LightBeam`으로 찾는다(노드 이름이 같아도 된다). lamp-arm.glb에서는 `Bulb`, 렌즈 `ArmLens`(ShadeInner), LED 비드 12개(LedRing)가 해당. OLED 화면 자리 `OledScreen`(글자는 웹 오버레이가 그린다).
- 문 경첩 `DoorPivot`(자식 `DoorPanel`, `DoorHandle`), 사람 `Person`(문 열림일 때만 보임). 방(`Floor`, `WallBack`, `WallLeft`, `Console*`, `Frame*` 등)은 그대로 둔다.
- 이름은 코드(`features/simulate/lib/gltfPose.ts` 상수)에서 그대로 찾으므로 바꾸지 않는다. 단위 미터. 홈 무대(studio)는 `STUDIO_HIDDEN_NODES`(방·문·사람·`WallCable`)를 숨긴다.
- 내보내기(환경 `lamp.glb`): `tools/export-lamp-glb.sh`(Blender 헤드리스, `tools/export_lamp_glb.py`). glTF Binary, +Y Up, Draco 없음, 카메라·조명·`Label_*` 제외. 램프 `lamp-arm.glb`는 팀 Blender 파일에서 같은 설정(glb, +Y Up, 애니메이션 없음)으로 내보내 파일만 바꾼다. 각 파일 2 MB 이하.

**R3F 연결**
- `GltfLampModel`이 `useGLTF([lamp.glb, lamp-arm.glb])`로 읽고 `composeLampScene`이 `SkeletonUtils.clone`으로 복제해 합친 뒤(발광 재질도 복제, 같은 재질은 복제본 하나 공유), 순수 함수 `applyLampPose(scene, pose)`가 이름으로 노드를 찾아 쓴다. 캐시 원본은 바꾸지 않는다.
- `Pan.rotation.y = −panToRad(pan)`(받침판 0이 −x에 있어 부호 반전), `Tilt.rotation.x = rest + tiltToRad(tilt)`. `DoorPivot.rotation.y = −doorToRad(open)`(블렌더 애니메이션 방향).
- `resolveItemModels(itemIds)`가 받침판마다 물건 모델을 고른다(같은 모델은 한 번만, 이어폰·직접 입력은 기본 상자). remaining인 물건만 보인다. 라벨은 drei `Html`로 받침판 앞에 한국어로 그린다.
- 조명: 발광 재질 `emissiveIntensity = 처음 값 × led/100`(0이면 `LightBeam` 숨김), `Tilt` 뼈 아래 `SpotLight`(`LampSpot`) intensity = led/100 × 4. `PadLed*`는 remaining이면 켜진다.
- `LampModel`은 ErrorBoundary + Suspense로 감싸 glb가 없거나 로딩에 실패하면 1차 프리미티브 모델(`PrimitiveLampModel`)로 폴백한다(같은 props).
- 카메라·OrbitControls target은 블렌더 `Camera`/`CameraTarget` 위치를 상수로 쓴다.

담당: 모델링은 트랙 D, 연결은 트랙 B. 램프 교체는 코드 변경 없이 `lamp-arm.glb`만, 방·물건 교체는 `lamp.glb`만 바꾸면 되도록 한다. 실제 glb를 읽는 테스트 `apps/web/test/lampGlb.test.ts`가 이름 변경을 잡는다.

---

## 6. 하드웨어 설계

### 6.1 핀맵 (ESP32 DevKit 30핀 🟦)

> **2026-12-12 개정: 보드가 아두이노 우노 R3로 바뀌었다.** 실제 수령 부품과 우노 핀맵은 [`hardware/wiring.md`](../../../hardware/wiring.md) 첫 절이 기준이고, 아래 ESP32 표는 참고용이다. 설계 결과:
> - 설정 전송: 우노 SRAM 2 KB라 `setConfig` 한 줄(≈1.5 KB)을 통째로 받을 수 없다. §4.2 프로토콜에 **분할 전송**(예: `setConfig`를 섹션별 여러 줄로 나누고 마지막에 `commit`)을 추가하고 웹 `WebSerialTransport`와 펌웨어를 함께 바꾼다. 저장은 NVS 대신 EEPROM(1 KB)에 이진 구조체.
> - 서보 4개(머리 좌우 1, 팔 높이 2, 1개 역할 미확인): `calibration`을 pan/tilt 2축에서 실제 축 구성으로 확장한다(스키마 변경 절차 §3). 끄덕임은 높이 서보 2개를 동시에 올렸다 내린다.
> - 조명은 꼬마전구 + MOSFET PWM. `led.brightness`/`pattern`은 그대로, 색은 없다. OLED는 U8x8(글자 전용) 라이브러리.
> - 자석 도어 센서(A 접점)와 레버 스위치 3개, PIR은 변경 없음.

| 기능 | GPIO | 비고 |
|------|:----:|------|
| Servo PAN (MG996R) | 18 | LEDC PWM 50 Hz, 외부 5V |
| Servo TILT (MG90S) | 19 | LEDC PWM 50 Hz, 외부 5V |
| Micro SW 1/2/3 | 32 / 33 / 25 | INPUT_PULLUP, 눌림 = LOW = 물건 있음 |
| PIR HC-SR501 | 27 | INPUT, HIGH = 감지. 센서 자체 지연 노브 최소, 점퍼는 리피트 트리거(H) 위치 (`hardware/wiring.md`에 반영할 것) |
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
├── platformio.ini          # env esp32dev (framework = arduino) + env native (호스트 테스트)
├── src/
│   ├── main.cpp            # setup/loop: 20 ms 고정 격자 틱 (지연 시 최대 5틱 따라잡기), 시리얼은 매 loop
│   ├── config/ConfigStore.{h,cpp}   # NVS(Preferences) ↔ LampConfig 구조체, JSON 파싱(ArduinoJson). DEFAULT 정의도 여기
│   ├── config/LampConfig.h          # 구조체 선언 (name 64 B, label 40 B, oledLabel 11 B) + DEFAULT extern
│   ├── io/Sensors.{h,cpp}           # 디바운스, PIR 쿨다운, mock 모드
│   ├── io/Actuators.{h,cpp}         # ESP32Servo ×2, LED(FastLED 또는 LEDC), OLED(Adafruit_SSD1306)
│   ├── logic/StateMachine.{h,cpp}   # §3.4
│   ├── logic/MotionPlayer.{h,cpp}   # §3.3 프리미티브 → 키프레임 보간
│   └── comm/SerialProtocol.{h,cpp}  # §4.2 NDJSON
├── test/
│   ├── fixtures/default-config.json   # `pnpm gen`이 생성. DEFAULT_CONFIG 일치 검사용
│   └── test_config/                   # native: 설정 계약 (현재 22건). Plan 4에서 MotionPlayer 벡터 비교 추가
└── README.md
```

펌웨어 검증은 스키마와 같아야 한다: `name` 1..20자, `label` 1..12자, `items[].id`는 enum 5종만, 모든 `*Ms`는 20의 배수(gap 분석 3.1).

라이브러리(정확한 버전으로 고정, 캐럿 범위 금지): ArduinoJson 7.x, ESP32Servo, Adafruit SSD1306 + GFX, FastLED(WS2812 선택 시). 현재 `platformio.ini`는 `^` 범위라 고정으로 바꾼다(gap 분석 F12).

---

## 8. 에러 처리

| 상황 | 처리 |
|------|------|
| AI 출력 스키마 위반 | 1회 재시도 → 폴백 DEFAULT_CONFIG(설정이 있을 때만) · 설정 없으면 config null + 재요청 안내 |
| `/api/plan` rate limit 초과 (공개 모드) | `429` + "잠시 후 다시 시도해 주세요". 방문자는 `/customize`로 직접 조절 가능하다고 안내 |
| 방문자가 `/apply` 진입 | 안내 + 소유자 로그인 버튼 (§4.4). 설정은 같은 페이지 세션 안에서만 유지(새로고침하면 초기화) |
| Web Serial 미지원/권한 거부 | Apply 비활성 + 안내(Chrome 데스크톱, USB 연결) |
| `setConfig` 응답 없음 3 s | 재전송 1회 → 실패 표시, 디바이스 재연결 버튼 |
| 펌웨어 JSON 파싱 실패 | `{"ok":false,"error":"parse"}`, 기존 Config 유지 (§4.2 공통 응답 규칙) |
| NVS 저장 실패 | RAM에는 적용, 응답 `persisted:false` + `warning:"nvs_save_failed"`. 웹은 "저장은 안 됐지만 지금은 동작합니다. 재부팅하면 이전 설정으로 돌아갑니다" 표시 |
| NVS 손상/빈 값 | DEFAULT 로드 후 `evt:log warn "nvs_load_failed_using_defaults"` |
| 서보 범위 초과 각도 | 0..180 클램프, 캘리브레이션 UI에서도 클램프 |
| 동작 중 전원 불안정(브라운아웃) | 서보 전원 분리로 예방, 재부팅 시 IDLE 복귀 |

---

## 9. 보안·안전

- LLM API 키는 서버 환경변수만, 클라이언트 번들에 노출 금지.
- `/api/plan`은 공개(§1.3)이므로 **필수**: IP별 분당 10회·일 100회 🟦, 서버 전체 일일 호출 상한(환경변수 `PLAN_DAILY_CAP`, 기본 2000). 초과 시 `429`. 메시지 길이 상한(요청 2000자, 이력 20개). 400 응답의 zod `issues`는 배포 시 필드 경로만 남긴다.
- 소유자 인증(§4.4): 비밀번호는 해시만 저장, 쿠키는 HttpOnly + SameSite=Lax + 서명. 로그인 시도는 IP별 분당 5회.
- 서버는 사용자 데이터를 저장하지 않는다. 대화·설정은 방문자 브라우저에만 남는다. 로그에는 IP와 타임스탬프만.
- 서보 전류로 인한 USB 포트 손상 방지: 외부 전원 필수.
- PIR·리드 스위치는 개인 데이터 아님. 카메라·마이크 없음.

---

## 10. 테스트 계획

| 종류 | 대상 | 도구 |
|------|------|------|
| Unit | lamp-schema 검증/기본값, behavior-engine 타임라인 | Vitest |
| Contract | 테스트 벡터 전부(현재 12개, 0.3 후 13개 이상)를 TS 엔진과 펌웨어 native 빌드가 모두 통과 | Vitest + `pio test -e native` |
| Integration | `/api/plan` 모킹 응답 → 검증 → store. 공개 모드 rate limit, `/apply` 보호(미로그인 리다이렉트) | Vitest |
| HW-in-loop | mock 모드로 시나리오 주입 → 시리얼 키프레임 로그 비교 | 스크립트 `tools/hil-check.ts` |
| E2E(선택) | /chat → /apply 플로우 | Playwright |
| 리허설 | 실물 10회 연속 3A/3B/4 | 체크리스트 `docs/04-report/rehearsal.md` |

핵심 케이스 (§3.2 프리셋과 1:1):
- [ ] `ITEM_MISSING_KEYS`: keys remaining → pointing(slots[keys]) + OLED "Missing: Keys", MISSING 유지
- [ ] `DOOR_OPEN_WARNING`: … → 문 열림 → shaking + blink → IDLE
- [ ] `ALL_PACKED`: 전부 taken → user 방향 nodding ×2 → IDLE
- [ ] `PICKUP_DURING_ALERT`: 알림 중 keys 집음(스위치 풀림) → 즉시 ALL_READY
- [x] `TWO_MISSING_REPEAT`: remaining 2개 → 1순위 가리킴, 재알림 시 2순위 (엔진 통과)
- [x] `PRESENCE_TIMEOUT_MID_MOTION`: 재알림 중 presence timeout → 절단 + 400 ms rest (엔진 통과, D1)
- [ ] `PARTIAL_PICKUP_DURING_ALERT`: 1순위 집음 → 2순위로 gaze 갱신, 자세 점프 없음 (D3·D4)
- [ ] 선점 자세 연속성: `DOOR_OPEN_WARNING`·`PICKUP_DURING_ALERT` 벡터에서 인접 키프레임 각도 차가 400 ms 이동 규칙을 넘지 않음 (D3)
- [x] PIR 쿨다운 내 재트리거 무시, presenceTimeout 후 IDLE (엔진 통과)
- [ ] 재부팅 후 Config 유지(HIL), `arm:false`에서 전이 없음(엔진 통과)
- [ ] 공개 모드: 방문자 `/apply` 접근 차단, rate limit `429`, 소유자 로그인 후 전송 성공

---

## 11. 클린 아키텍처 (apps/web)

| Layer | 위치 |
|-------|------|
| Presentation | `src/app/{chat,customize,customize/items,customize/detail,customize/summary,simulate,apply,login}`, `src/components/*` (공용 `AppShell`·`Sidebar`·`TopBar`·`ui/*`), `src/features/*/components` |
| Application | `src/features/*/hooks`, `src/store/` (`useLampStore`: draft/config, `useDeviceStore`) |
| Domain | `packages/lamp-schema`, `packages/behavior-engine` (순수 TS, 브라우저 API 의존 없음) |
| Infrastructure | `src/lib/transport/*`, `src/app/api/plan/route.ts`, `src/lib/planRequest.ts`(요청·응답 DTO), `src/lib/llm/<provider>.ts`(공급자 어댑터, §4.1), `src/lib/auth/*` + `src/proxy.ts`(§4.4; Next.js 16의 `middleware.ts` 후속), `src/lib/rateLimit.ts` |

규칙: Domain 패키지는 React·DOM·Node API를 import하지 않는다 (펌웨어 규칙과 1:1 대응 유지 목적).

### 11.1 결정 기록 (엔진·펌웨어 공통 규칙)

| ID | 날짜 | 결정 | 근거·위치 |
|----|------|------|-----------|
| D1 | 2026-11-10 | **IDLE 진입 시 동작 절단.** 어떤 상태에서든 IDLE로 들어가는 틱에 재생 중인 모션을 끊고, 그 틱의 자세·LED에서 rest 자세와 `idle.ledBrightness`로 400 ms(ease-in-out) 복귀한다. `oledText`는 IDLE 진입 틱부터 비운다. 주로 MISSING 중 presence timeout(사람이 물건 없이 떠남)에서 일어난다. | §1.2 "항상 안전 상태로 복귀". 엔진 `buildReturnToRest()`, 시나리오 `PRESENCE_TIMEOUT_MID_MOTION`, `packages/lamp-schema/vectors/README.md` 규칙 1 |
| D2 | 2026-11-10 | **진동은 완전한 사이클 단위로 자른다.** nodding/shaking은 `min(repeat, floor(durationMs / cycleMs))`회만 재생해 사이클 중간에서 튀지 않는다. 한 사이클도 안 들어가면 사이클 길이를 `durationMs`로 줄인 1회를 재생한다. | §3.3 "반복 수가 durationMs를 초과하면 잘린다"의 해석. 엔진 `wholeCycles()`, vectors README 규칙 2 |
| D3 🟦 | 2026-11-10 (제안, 팀 확인 필요) | **선점 시 자세 연속.** 새 알림(MISSING→DOOR_WARNING, MISSING→ALL_READY, D4의 재알림)이 재생 중 모션을 끊을 때, 새 모션의 400 ms gaze 이동은 **선점 틱의 자세·LED에서** 시작한다. 어떤 전이에서도 한 틱에 각도가 뛰지 않는다. 현재 엔진은 rest에서 시작해 tilt가 20 ms에 20° 뛴다(`DOOR_OPEN_WARNING__pointing` 3980→4000). `buildMotion(from: Pose)`로 고치고 벡터를 재생성하며 `timeline.test.ts`의 점프 기대값을 바꾼다. | §1.2 "불연속 금지", gap 분석 C17·3.1 🔴. 실물 서보 충격 방지 |
| D4 🟦 | 2026-11-10 (제안, 팀 확인 필요) | **부분 집음 시 gaze 갱신.** MISSING 중 집어 간 물건이 현재 gaze 대상이면 그 틱에 새 알림을 시작한다(남은 1순위를 향해 missingItem 동작 처음부터, D3로 자세 연속, 재알림 타이머 리셋). gaze 대상이 아니면 OLED만 갱신. 둘 다 `evt:state`(MISSING, 새 remaining)를 다시 낸다. 시나리오 `PARTIAL_PICKUP_DURING_ALERT` 추가. | §3.4 "gaze 대상을 갱신"의 구체화. gap 분석 S8 ❌ |
| D5 | 2026-11-21 | **LLM 공급자 = Claude.** 모델 `claude-opus-5-5`, 도구 호출, 서버 측 폴백. 키는 서버 전용. | §4.1, `apps/web/src/lib/llm/claude.ts` |
| D7 | 2026-11-22 | **Codex CLI 공급자 + 말한 물건만.** `LLM_PROVIDER=codex`는 서버가 `codex exec -m gpt-6.2-astra --output-schema`를 실행해 ChatGPT 구독으로 GPT를 쓴다(키 불필요, 로컬 전용). 모든 공급자의 프롬프트에서 items는 사용자가 언급한 물건만(1~3개) 담고 지갑·열쇠·우산을 자동 보충하지 않는다. | §4.1, `apps/web/src/lib/llm/codex.ts`, `planTool.ts`, `stub.ts` |
| D6 | 2026-11-21 | **무료 LLM 공급자 = Gemini · Ollama.** OpenAI 호환 Chat Completions 어댑터 하나로 지원한다. Gemini 기본 모델 `gemini-3.1-flash-lite`, 429/5xx 시 `gemini-3-flash-preview`로 1회 전환, 키(`GEMINI_API_KEY`)는 서버 전용. Ollama 기본 모델 `qwen3:8b`, 로컬 전용(배포 불가), `<think>` 태그 제거. `LLM_MODEL`은 공통. | §4.1, `apps/web/src/lib/llm/openaiCompat.ts`, `index.ts` |
| D8 | 2026-11-22 | **첫 방문 빈 상태·행동 잠금 튜토리얼.** 첫 방문은 저장된 설정 없이(`config: null`) 시작하고, 환영 팝업 뒤 게임식 비추기 오버레이(배경 어둡게, 눌러야 할 요소만 밝게, 카드는 중앙)가 실제 행동(추천 도착·적용·재생·전송)이 있어야만 다음 단계로 넘어간다(홈 체크리스트 카드·화면 아래 고정 카드는 팀 피드백으로 폐기, 2026-11-24). 대상이 화면을 거의 다 차지해 카드가 겹치지 않게 놓일 자리가 없으면(휴대폰) 눌러야 할 버튼(`focus`)만 비춘다(2026-11-24 휴대폰 피드백). 저장소 v4는 옛 규칙으로 만든 대화·추천을 버린다. 설정이 없으면 AI에 '현재 설정: 없음'을 보내며 기본 설정으로 폴백하지 않는다. 근거: 바이브 프로토타이핑 전제(사용자가 말한 것만으로 설정이 만들어진다). | §4.1, `apps/web/src/store/useLampStore.ts`, `docs/superpowers/plans/2026-11-22-lamp-first-run.md` |

**미결 (팀 결정 필요)**

- Q1. DOOR_WARNING 재생 중 남은 물건을 모두 집으면(remaining → 0) ALL_READY로 가는가, 경고를 끝까지 재생하고 IDLE로 가는가? 현재 엔진은 후자(§3.4 "1회는 끝까지 재생").
- Q2. 부팅할 때 문이 이미 열려 있거나 물건이 받침판에 있으면 어떻게 하는가? 현재 엔진은 PIR·문 입력의 이전 값을 `false`로 시작하므로, 부팅 시 이미 열린 문은 첫 틱에 상승 에지로 처리되어 물건이 남아 있으면 바로 DOOR_WARNING이 된다(이미 HIGH인 PIR도 같은 방식으로 CHECKING). 펌웨어(Plan 4)에서 의도된 동작인지 결정해 엔진에 반영한다.
- Q3. ~~LLM 공급자~~ → D5로 결정(2026-11-21).
- Q4. 소유자 인증 방식 A(비밀번호 하나) vs B(Google 로그인, 팀원 여러 명). 0.3은 A로 진행.
- Q5. 배포처. Vercel(권장, Next.js 기본) vs 팀 서버. QR 주소와 OAuth(B 선택 시) 도메인이 여기에 묶인다.

---

## 12. 코딩 컨벤션

- TS: strict, ESLint + Prettier, 컴포넌트 PascalCase, 훅 `useXxx`, 상수 UPPER_SNAKE.
- 시간 단위는 항상 `Ms` 접미사, 각도는 `Deg` 접미사 또는 주석.
- C++: `PascalCase` 클래스, `camelCase` 함수, 멤버 `m_` 접두 없이 `trailing_`. 20 ms 틱 안에서 블로킹 `delay()` 금지.
- 커밋: Conventional Commits (`feat(fw): ...`, `feat(web): ...`, `feat(schema): ...`).
- 환경변수: `LLM_PROVIDER`(기본 `stub`, `claude`, `gemini`, `ollama`), `ANTHROPIC_API_KEY`(claude일 때 필수, 서버 전용), `GEMINI_API_KEY`(gemini일 때 필수, 서버 전용), `OLLAMA_BASE_URL`(기본 `http://localhost:11434/v1`), `LLM_MODEL`(선택, 모든 공급자 공통, claude 기본 `claude-opus-5-5`), `OWNER_PASSWORD_HASH`, `AUTH_COOKIE_SECRET`(32자 이상), `PLAN_DAILY_CAP`(기본 2000), `NEXT_PUBLIC_DEFAULT_TRANSPORT=serial|mock`(http는 Stretch). `OPENAI_API_KEY`는 읽지 않는다(D5). `NEXT_PUBLIC_` 접두는 전송 기본값에만 쓴다.
- Prettier는 `tools/check.sh`와 CI에서 `prettier --check`로 강제한다(gap 분석 K4).

---

## 13. 구현 순서

1. [x] `packages/lamp-schema`: zod 스키마, DEFAULT_CONFIG, JSON Schema 생성, 시나리오 프리셋, 테스트 벡터 (Foundation, 2026-11-10 master 병합)
2. [x] `packages/behavior-engine`: 프리미티브 3종 + `buildTimeline()` + 벡터 테스트 (Foundation)
3. [x] `firmware`: 스캐폴딩, SerialProtocol + ConfigStore(ping/setConfig/getConfig), native 테스트 22건 (Foundation)
4. [~] `apps/web`: 스캐폴딩·store·4 라우트 셸·`/api/plan` 스텁까지 완료 (Foundation). Plan 2(`docs/superpowers/plans/2026-11-11-lamp-web.md`): 사이드바 셸 · 홈 · `/chat` · `/customize` 3화면 · 소유자 로그인 · `DeviceTransport` · `/apply` 5단계. Plan 3: `/simulate`와 홈 미리보기(R3F, §5.6). Plan 3 1차(`/simulate` + 홈 `LampScene`, 프리미티브) 완료 2026-11-21; glb 교체는 9번.
5. [x] 엔진 수정 D3·D4 + 벡터 재생성 (gap round 1, 2026-11-11 master 병합)
6. [ ] 공개 모드: 배포(Q5), QR (로그인·`/apply` 보호·rate limit은 Plan 2)
7. [ ] `firmware`: Sensors(mock 모드 우선) → StateMachine → MotionPlayer → Actuators(부품 도착 후)
8. [ ] 통합: 테스트 벡터 양쪽 통과 → 실물 end-to-end
9. [ ] Blender 모델 교체(§5.6), 캘리브레이션 UI, 리허설 체크리스트(§5.5), Stretch

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 0.1 | 2026-11-09 | 초안 | Claude |
| 0.2 | 2026-11-10 | §11 라우트를 실제 구조로, §3.4 MISSING 재알림 사이 rest 복귀로 정정, §11.1 결정 D1·D2와 미결 Q1·Q2 추가 | Claude |
| 0.6 | 2026-11-21 | §4.1 무료 공급자 D6(Gemini·Ollama), §11.1·§12 갱신 | Claude |
| 0.5 | 2026-11-21 | §4.1 LLM 공급자 결정(Claude, D5), §5.1·§5.2 홈 미리보기와 `/simulate` 1차 반영, §13 갱신 | Claude |
| 0.4 | 2026-11-20 | **UI를 팀 Figma 와이어프레임에 맞춤** (대응표 `docs/02-design/ui/figma-wireframe-map.md`): §5.1 7단계 스테퍼 → 사이드바 4공간(홈 · 대화창 · 설정 · 미리보기) + `/customize` 하위 3화면 + `/apply` 5단계, 저장 모델 draft/config 분리와 미저장 이탈 확인, 홈에 미리보기 · 챙길 물건 · 채팅. §5.2 컴포넌트 표를 Figma 디자인 시스템 15종에 대응. §5.3 라벤더 → Figma 토큰(accent `#3E6455`, bg `#F7F6F2` 등), Pretendard `next/font`. §4.2 `getSensors` 명령 · `evt:sensors` 이벤트 추가(센서 점검 화면). §4.4 배지 위치, `middleware.ts` → `src/proxy.ts`. §11 · §13 갱신. 스키마(§3)는 변경 없음: 상황 토글 OFF = `motion: 'none'`, 움직임 스타일 = `intensity` | Claude |
| 0.3 | 2026-11-10 | **범위 변경**: §1.3 공개 체험 모드 + 소유자 전용 실물 전송, §4.4 소유자 인증, §9 공개 모드 보안. **LLM 공급자 보류**(§4.1, Q3): Claude API 연결 중단, 어댑터 경계 정의. §5.6 Blender→glTF→R3F 파이프라인(Unity·Unreal 불채택), §5.1 챗 안 미리보기, §5.3 UX/UI는 Codex 워커 분담. gap 분석 역갱신: §3.1 길이·범위·20 ms 배수, §3.2 프리셋 표(endMs, `PRESENCE_TIMEOUT_MID_MOTION`, `PARTIAL_PICKUP_DURING_ALERT`), §3.3 파형·return ease·OLED·벡터 형식, §3.4 재알림 `max` 규칙·부분 집음, §4.2 `persisted`·공통 응답, §7 native·fixtures·버전 고정, §8·§10·§11·§12·§13 갱신. §11.1 결정 D3(선점 자세 연속)·D4(부분 집음 gaze 갱신) 제안, Q3~Q5 추가 | Claude |
