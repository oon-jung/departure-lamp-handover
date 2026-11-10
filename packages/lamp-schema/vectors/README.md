# 골든 테스트 벡터

`@lamp/behavior-engine`이 생성한 기대 동작 기록이며, 펌웨어가 동일한 동작을 하는지 검증하는 기준입니다. 직접 수정하지 마세요. `pnpm --filter @lamp/behavior-engine gen`으로 재생성합니다.

## 형식 (`<id>.json`)

- `id`: `<시나리오>__<모션>`(ALL_PACKED는 `allReady.motion`, 그 외는 `missingItem.motion`) 또는 `<시나리오>__default`
- `config`: 사용한 `LampConfig` 전체
- `scenario`: 입력 이벤트(`pir`, `switch`, `door`)와 초기 상태, 종료 시각 `endMs`
- `tolerance`: `{ angleDeg: 2, timeMs: 40 }`
- `expected.stateTransitions`: `{ tMs, state, remaining }` 목록 (MISSING 중 남은 물건 목록 변경도 포함)
- `expected.keyframes`: `{ tMs, pan, tilt, led, oledText }`, 500 ms 간격 + 모든 상태 전이 시각 (+ 동작 중 IDLE 진입이면 진입 + 200 ms, 아래 규칙 1)

## 비교 방법

펌웨어에 같은 `config`와 `scenario` 이벤트를 주입하고 `evt:state`와 `evt:keyframe` 로그를 수집합니다.

1. `evt:state`: 상태와 시각 순서가 `stateTransitions`와 일치해야 하며, 시각 오차는 ±40 ms 이내입니다.
2. `evt:keyframe`: 각 기대 키프레임의 `tMs` 기준 ±40 ms 안의 로그와 비교합니다. `pan`/`tilt`는 ±2도 이내, `led`와 `oledText`는 정확히 일치해야 합니다.
3. 엔진 틱은 20 ms 단위이며, `durationMs`와 `timing.*Ms`는 20의 배수입니다.

## 엔진 규칙 (펌웨어가 그대로 이식할 것)

1. **IDLE 진입 시 동작 절단 + 400 ms 복귀.** 어떤 상태에서든 IDLE로 들어가는 틱에 재생 중인 모션을 끊고, 그 틱의 키프레임(pan, tilt, led)에서 rest 자세(`calibration.pan.rest`, `calibration.tilt.rest`)와 `idle.ledBrightness`로 400 ms(`MOTION_CONSTANTS.returnMs`) ease-in-out 보간한다. 진입 틱이 f=0, 진입 + 400 ms 틱이 정확히 rest다. `oledText`는 IDLE 진입 틱부터 `null`이고, 이후 상태는 IDLE이다. ALL_READY/DOOR_WARNING은 동작이 끝난 틱에 IDLE로 가므로 이미 rest라 변화가 없다. 실제로 걸리는 경우는 MISSING 중 `presenceTimeoutMs` 만료(사람이 물건 없이 떠남)다. 구현: `buildReturnToRest()` (`packages/behavior-engine/src/motion.ts`).
2. **진동은 완전한 사이클 단위로 자른다.** nodding/shaking은 `min(repeat, floor(durationMs / cycleMs))`회의 완전한 사이클만 재생하고 끝나면 gaze 자세로 홀드한다 (`cycleMs`: nodding `nodCycleMs / speed`, shaking `2 × shakeHalfCycleMs / speed`). 한 사이클도 들어가지 않으면(`durationMs < cycleMs`, 예: nodding medium 600 ms에 `durationMs` 500) 사이클 길이를 `durationMs`로 줄인 1회를 재생해 gaze로 끝낸다. 사이클 중간에서 잘려 튀는 일이 없다. pointing의 두드림은 기존대로 `durationMs`를 넘는 두드림만 뺀다. 구현: `wholeCycles()` (`packages/behavior-engine/src/motion.ts`). 기본 설정 벡터는 모두 완전한 사이클로 끝나므로 이 규칙으로 바뀌지 않았다.
3. **선점 시 자세 연속 (D3).** 새 알림이 시작되는 틱에는 재생 중이던 모션이 **그 틱에 보여줄 자세**(pan·tilt)를 그대로 출력하고, 그 자세를 새 모션의 f=0으로 삼아 400 ms(ease-in-out) 동안 새 gaze 자세로 이동한다(선점 틱이 f=0, 선점 + 400 ms 틱이 정확히 gaze 자세, 규칙 1과 같은 타이밍). 재생 중인 모션이 없으면 rest 자세에서 시작한다. 규칙 1(IDLE 진입)과 같은 관례라 어떤 전이에서도 한 틱에 각도가 뛰지 않는다. LED는 선점 틱(t=0)부터 새 spec의 패턴(`ledAt(spec, 0)`)을 따른다. 구현: `buildMotion(…, from)`, `buildTimeline()`의 alert 분기(`motion[i]`).
4. **부분 집음 시 gaze 갱신 (D4).** MISSING 중 집어 간 물건이 현재 gaze 대상이면 그 틱에 `evt:state`(MISSING, 새 remaining) 다음 새 missingItem 알림(남은 1순위, 규칙 3으로 이동, 재알림 타이머 리셋). "현재 gaze 대상"은 마지막 missingItem 알림이 바라본 물건이며, 모션이 끝나 재알림 간격을 기다리며 쉬는 동안에도 계속 대상으로 남는다. 쉬는 중에 그 물건을 집어도 같은 틱에 새 알림이 즉시 시작된다(rest 자세에서, 규칙 3). 재알림 타이머는 D4 알림 시점에 다시 시작한다: 다음 재알림 = D4 알림 시각 + max(`repeatIntervalMs`, 400 + `durationMs` + 400). gaze 대상이 아니면 `evt:state`만 내고 OLED 목록만 바뀐다. 구현: `LampStateMachine.tickMissing()`.

## 시나리오 프리셋

| 시나리오 | 벡터 | 확인하는 것 |
|----------|------|-------------|
| `ITEM_MISSING_KEYS` | `__pointing` `__nodding` `__shaking` | 열쇠 누락 알림, missingItem 모션 3종 |
| `ALL_PACKED` | `__pointing` `__nodding` `__shaking` | 모두 챙김 → ALL_READY → IDLE, allReady 모션 3종 |
| `DOOR_OPEN_WARNING` | `__pointing` `__nodding` `__shaking` | 문 열림 선점(preempt) |
| `PICKUP_DURING_ALERT` | `__default` | 알림 중 물건 집음 → ALL_READY |
| `TWO_MISSING_REPEAT` | `__default` | 재알림 간격, gaze 순환 |
| `PRESENCE_TIMEOUT_MID_MOTION` | `__default` | PIR 500→1000 ms, 두 번째 알림(15700) 재생 중 20980에 presence timeout → IDLE, 규칙 1 |
| `PARTIAL_PICKUP_DURING_ALERT` | `__default` | wallet(gaze) 집음 @2500 → keys로 400 ms 이동, 재알림 17500(타이머 리셋), 규칙 3·4 |
