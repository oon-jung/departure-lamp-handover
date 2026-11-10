# Gap Round 1 — 엔진 D3·D4 + 펌웨어 계약 정합 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** gap 분석 🔴 2건(C17 선점 자세 점프, S8 부분 집음 gaze 미갱신)과 🟡 4건(중복 ALL_PACKED 벡터, 펌웨어 검증 느슨함, 파싱 에러 문자열, platformio 캐럿 범위)을 Plan 4(펌웨어 이식) 전에 고친다.

**Architecture:** `buildMotion()`에 시작 자세 `from: Pose`를 추가해 모든 알림이 직전 틱의 자세에서 400 ms 이동을 시작하게 하고(D3), `LampStateMachine.tickMissing()`이 gaze 대상이 집어 올려지면 그 틱에 새 missingItem 알림을 내도록 한다(D4). 벡터 생성 규칙을 `src/vectorConfig.ts` 한 곳에 두어 생성기와 테스트가 같은 규칙을 쓰고, 새 시나리오 `PARTIAL_PICKUP_DURING_ALERT`를 추가해 13개 벡터를 재생성한다. 펌웨어는 파서·응답 문자열·라이브러리 버전만 바꾼다(동작 이식은 Plan 4).

**Tech Stack:** TypeScript strict + Vitest (`packages/behavior-engine`, `packages/lamp-schema`), zod, PlatformIO native(Unity) + ArduinoJson 7.

**Spec:** `docs/02-design/features/departure-assistant-lamp.design.md` v0.3 — §3.2 프리셋 표, §3.3 모션 규칙, §3.4 상태 규칙(부분 집음), §4.2 공통 응답 규칙, §7 라이브러리 고정, §11.1 결정 D3·D4. 근거: `docs/03-analysis/departure-assistant-lamp.analysis.md` §9.1(🔴 1·2, 🟡 1~4).

## Global Constraints

- 엔진 틱은 20 ms(`MOTION_CONSTANTS.tickMs`), gaze 이동 `gazeMoveMs` = 400, 복귀 `returnMs` = 400, ease는 기존 `ease()`(ease-in-out quadratic) 그대로.
- Domain 패키지(`packages/*/src/**/*.ts`)는 React·DOM·Node API(`fs`, `path`, `node:*`)를 import하지 않는다. `scripts/`와 `test/`는 예외.
- 시간 단위는 `Ms` 접미사, 각도는 `Deg` 접미사 또는 주석.
- 벡터 파일은 `pnpm gen`(루트)으로만 재생성하고 손으로 편집하지 않는다. 벡터 형식 `{id, config, scenario, tolerance: {angleDeg: 2, timeMs: 40}, expected: {stateTransitions, keyframes}}`, 표본은 500 ms 간격 + 모든 상태 전이 시각 + (동작 중 IDLE 진입이면) 진입 + 200 ms.
- 엔진 규칙이 바뀌면 `packages/lamp-schema/vectors/README.md` "엔진 규칙"에 번호를 이어 적는다(현재 1 = D1, 2 = D2).
- 커밋은 Conventional Commits: `fix(engine)`, `feat(schema)`, `fix(fw)`, `chore(fw)`, `docs(...)`. 변경한 파일만 `git add <path>`로 스테이징한다. **`docs/02-design/`, `docs/03-analysis/`, `docs/.pdca-status.json`은 이 브랜치의 어떤 커밋에도 넣지 않는다**(사용자가 검토 중인 미커밋 변경).
- 펌웨어: `JsonDocument`만 사용, 20 ms 틱 루프에 블로킹 없음. 확인은 `cd firmware/lamp-esp32 && pio test -e native`(`pio`는 `$HOME/Library/Python/3.9/bin/pio`).
- LED는 D3의 영향을 받지 않는다: 새 알림의 LED는 §3.3 규칙대로 t=0부터 새 spec의 `ledAt(spec, 0)`를 따른다(시작 자세 연속은 pan·tilt에만 적용). 근거: §3.3 "LED 변화는 gaze 이동과 동시에(t=0) 시작한다 — 경고 시작 측정 기준".

## Review Focus

1. **선점 틱의 LED**: D3 적용 후에도 선점 틱(예: `DOOR_OPEN_WARNING` 4000 ms)의 `led`가 새 spec의 `ledAt(spec, 0)`(doorWarning blink high → 100)이어야 한다. Task 1 테스트 `preempting alert starts from the running pose and its own LED`.
2. **알림 사이(rest 대기 중) 부분 집음**: 모션이 끝나 rest에 있는 동안 gaze 대상을 집으면 D4로 즉시 새 알림이 rest에서 시작해야 하며(점프 없음), 재알림 타이머가 그 시각으로 리셋된다. Task 2 테스트 `partial pickup after the motion ended re-alerts from rest and resets the timer`.
3. **gaze 대상이 아닌 물건 집음**: 알림을 끊지 않고 OLED만 갱신, `evt:state` 재발행, 재알림 시각 불변. Task 2 테스트 `picking up a non-gazed item keeps the running alert`.
4. **같은 틱에 문 열림 + 집음**: `doorRise`가 D4보다 먼저 평가되어 DOOR_WARNING이 이긴다(기존 `tick()` 순서 유지). Task 2 테스트 `door rise on the same tick as a partial pickup wins`.
5. **펌웨어 파서가 스키마와 같은 입력을 거부**: 빈 `name`, enum 밖 `items[].id`를 거부하고 기존 Config를 보존한다. Task 5 테스트 `test_reject_empty_name`, `test_reject_unknown_item_id`.

---

### Task 1: D3 — `buildMotion(from)` 선점 자세 연속

**Files:**
- Modify: `packages/behavior-engine/src/motion.ts:71-117`
- Modify: `packages/behavior-engine/src/timeline.ts:73-82`
- Test: `packages/behavior-engine/test/motion.test.ts`, `packages/behavior-engine/test/timeline.test.ts:66-73`

**Interfaces:**
- Consumes: `Pose` (`src/gaze.ts`), `restPose(config)`, `Keyframe`.
- Produces: `buildMotion(config: LampConfig, situation: Situation, gazeItem: ItemId | null, startMs: number, oledText: string | null, from: Pose = restPose(config)): Keyframe[]`. 기존 5-인자 호출은 동작이 변하지 않는다. Task 2·3의 timeline/벡터는 이 시그니처를 쓴다.

- [ ] **Step 1: `motion.test.ts`에 실패 테스트 2개 추가**

```ts
it('buildMotion from a non-rest pose starts there and reaches gaze at gazeMoveMs', () => {
  const c = withSpec('doorWarning', { motion: 'none' });
  const kf = buildMotion(c, 'doorWarning', 'keys', 1000, null, { pan: 50, tilt: 118 });
  expect(at(kf, 1000)).toMatchObject({ pan: 50, tilt: 118 });
  expect(at(kf, 1200)).toMatchObject({ pan: 70, tilt: 114 }); // ease(0.5) = 0.5
  expect(at(kf, 1400)).toMatchObject({ pan: 90, tilt: 110 });
  // LED follows the new spec from t=0 (design §3.3), not the previous frame
  expect(at(kf, 1000).led).toBe(ledAt(c.behaviors.doorWarning, 0));
});

it('buildMotion default from is the rest pose', () => {
  const c = clone();
  expect(buildMotion(c, 'missingItem', 'keys', 0, null)).toEqual(
    buildMotion(c, 'missingItem', 'keys', 0, null, restPose(c)),
  );
});
```

- [ ] **Step 2: 실패 확인**

Run: `pnpm --filter @lamp/behavior-engine test -- motion`
Expected: FAIL — 첫 테스트 `at(kf, 1000)`가 `{pan: 90, tilt: 90}`(rest 시작), 둘째는 통과해도 무방.

- [ ] **Step 3: `buildMotion`에 `from: Pose = restPose(config)` 6번째 인자 추가**

`motion.ts:92-96`의 gaze 이동 구간에서 `rest.pan/rest.tilt` 대신 `from.pan/from.tilt`에서 lerp. return 구간(`motion.ts:102-106`)은 그대로 `rest`로 복귀. JSDoc에 "frame 0 = `from` pose; LED는 t=0부터 `ledAt(spec, 0)`(§3.3)" 한 줄.

- [ ] **Step 4: `timeline.test.ts:66-73` 선점 테스트의 기대값을 D3로 바꾸고 연속성 테스트 추가**

```ts
it('a new alert preempts the running motion from its current pose (D3)', () => {
  const t = buildTimeline(DEFAULT_CONFIG, scenario('DOOR_OPEN_WARNING'));
  // missing-item pointing motion still holds pan 90 / tilt 110 on the tick before
  expect(at(t, 3980)).toMatchObject({ pan: 90, tilt: 110 });
  // preempting tick: same pose, door-warning LED (blink high → 100) already on
  expect(at(t, 4000)).toMatchObject({ pan: 90, tilt: 110, led: 100 });
  // door-warning gaze for keys is also pan 90 / tilt 110, so the 400 ms move holds the pose
  expect(at(t, 4200)).toMatchObject({ pan: 90, tilt: 110 });
  expect(at(t, 4400)).toMatchObject({ pan: 90, tilt: 110 });
  expect(at(t, 4500).pan).toBe(125);
  expect(at(t, 5000).pan).toBe(77);
});

// Per-tick step bounds (deg per 20 ms): shaking high 2·35·sin(π·20/384.6) ≈ 11.4 (+1 rounding);
// tilt: nodding high 28·π·20/461 ≈ 3.8, gaze move ≤ (118−90)/10 = 2.8 (+1 rounding).
const MAX_PAN_STEP_DEG = 13;
const MAX_TILT_STEP_DEG = 6;

it('no single tick jumps more than the motion primitives allow (D1·D3)', () => {
  for (const s of Object.values(SCENARIOS)) {
    for (const motion of ['pointing', 'nodding', 'shaking'] as const) {
      const c = structuredClone(DEFAULT_CONFIG);
      c.behaviors.missingItem.motion = motion;
      const t = buildTimeline(c, s);
      t.keyframes.slice(1).forEach((k, i) => {
        const p = t.keyframes[i]!;
        expect(Math.abs(k.pan - p.pan), `${s.id}/${motion} pan @${k.tMs}`).toBeLessThanOrEqual(MAX_PAN_STEP_DEG);
        expect(Math.abs(k.tilt - p.tilt), `${s.id}/${motion} tilt @${k.tMs}`).toBeLessThanOrEqual(MAX_TILT_STEP_DEG);
      });
    }
  }
});
```

- [ ] **Step 5: 실패 확인**

Run: `pnpm --filter @lamp/behavior-engine test -- timeline`
Expected: FAIL — 4000 ms tilt가 90(점프), 연속성 테스트는 `DOOR_OPEN_WARNING` tilt @4000 step 20 > 6.

- [ ] **Step 6: `timeline.ts:73-82` alert 분기에서 `from`을 넘긴다**

IDLE 분기(`timeline.ts:63-69`)와 같은 방식: `const prev = motion[i]; const from: Pose = prev ? { pan: prev.pan, tilt: prev.tilt } : rest;` 를 두 분기가 공유하도록 루프 머리로 끌어올려도 좋다(IDLE 분기는 여전히 `Keyframe`이 필요하므로 `prev ?? restFrame` 유지). `buildMotion(config, ev.situation, ev.gazeItem, t, oledTextFor(...), from)`.

- [ ] **Step 7: 통과 확인 + 벡터 테스트 실패 확인(의도된 drift)**

Run: `pnpm --filter @lamp/behavior-engine test`
Expected: motion·timeline·stateMachine PASS, `vectors.test.ts`의 `DOOR_OPEN_WARNING__*`·`PICKUP_DURING_ALERT__default`는 FAIL(벡터 재생성 전). 벡터는 Task 3에서 재생성하므로 이 태스크에서는 **재생성하지 않는다**.

- [ ] **Step 8: Commit**

```bash
git add packages/behavior-engine/src/motion.ts packages/behavior-engine/src/timeline.ts packages/behavior-engine/test/motion.test.ts packages/behavior-engine/test/timeline.test.ts
git commit -m "fix(engine): start a preempting motion from the running pose (D3)"
```

---

### Task 2: D4 — 부분 집음 시 gaze 갱신 + 시나리오 `PARTIAL_PICKUP_DURING_ALERT`

**Files:**
- Modify: `packages/lamp-schema/src/scenario.ts:29-35, 82-93`
- Modify: `packages/behavior-engine/src/stateMachine.ts:109-133`
- Test: `packages/lamp-schema/test/scenario.test.ts:27-35`, `packages/behavior-engine/test/stateMachine.test.ts`, `packages/behavior-engine/test/timeline.test.ts`

**Interfaces:**
- Consumes: `LampStateMachine.tick()`, `alert()`, `sameList()`, `SCENARIOS`.
- Produces: `ScenarioId`에 `'PARTIAL_PICKUP_DURING_ALERT'` 추가; `SCENARIOS.PARTIAL_PICKUP_DURING_ALERT = { id, label: 'Top item picked up during alert', initialRemaining: [true, true, false], events: [{ tMs: 500, type: 'pir', value: true }, { tMs: 2500, type: 'switch', index: 0, remaining: false }], endMs: 12000 }`. Task 3의 벡터가 이 시나리오를 쓴다.

- [ ] **Step 1: `scenario.test.ts` endMs 표에 `PARTIAL_PICKUP_DURING_ALERT: 12000` 추가, 실패 확인**

Run: `pnpm --filter @lamp/schema test -- scenario`
Expected: FAIL — 키 누락.

- [ ] **Step 2: `scenario.ts`에 ScenarioId와 프리셋 추가(Interfaces의 값 그대로, 주석 한 줄: "wallet(1순위, gaze 대상) 집음 → keys로 gaze 갱신, D4")**

Run: `pnpm --filter @lamp/schema test && pnpm --filter @lamp/schema build`
Expected: PASS (엔진은 `@lamp/schema`의 dist를 쓰므로 build 필수).

- [ ] **Step 3: `stateMachine.test.ts`에 실패 테스트 4개 추가**

```ts
it('PARTIAL_PICKUP_DURING_ALERT: picking up the gazed item re-alerts toward the next item at that tick (D4)', () => {
  const ev = runScenario(SCENARIOS.PARTIAL_PICKUP_DURING_ALERT);
  const a = alerts(ev, 'missingItem');
  expect(a.map((x) => [x.gazeItem, x.tMs])).toEqual([['wallet', 700], ['keys', 2500]]);
  expect(a[1]!.remaining).toEqual(['keys']);
  const states = ev.filter((e) => e.type === 'state' && e.state === 'MISSING');
  expect(states.map((e) => [e.tMs, e.remaining])).toEqual([[700, ['wallet', 'keys']], [2500, ['keys']]]);
  // event order on the pickup tick: state first, then alert
  const atTick = ev.filter((e) => e.tMs === 2500).map((e) => e.type);
  expect(atTick).toEqual(['state', 'alert']);
});

it('picking up a non-gazed item keeps the running alert (OLED only)', () => {
  // gaze wallet @700; keys (not gazed) taken @2500 → no new alert, state re-emitted, re-alert still @15700
  const ev = run(DEFAULT_CONFIG, [true, true, false], [
    { tMs: 500, type: 'pir', value: true },
    { tMs: 2500, type: 'switch', index: 1, remaining: false },
  ], 16000);
  const a = alerts(ev, 'missingItem');
  expect(a.map((x) => [x.gazeItem, x.tMs])).toEqual([['wallet', 700], ['wallet', 15700]]);
  expect(ev.find((e) => e.type === 'state' && e.tMs === 2500)).toMatchObject({ state: 'MISSING', remaining: ['wallet'] });
});

it('partial pickup after the motion ended re-alerts from rest and resets the timer', () => {
  // missing motion 700..6500; wallet (gazed) taken @8000 while waiting at rest → alert keys @8000, next @23000
  const ev = run(DEFAULT_CONFIG, [true, true, false], [
    { tMs: 500, type: 'pir', value: true },
    { tMs: 8000, type: 'switch', index: 0, remaining: false },
  ], 24000);
  const a = alerts(ev, 'missingItem');
  expect(a.map((x) => [x.gazeItem, x.tMs])).toEqual([['wallet', 700], ['keys', 8000], ['keys', 23000]]);
});

it('door rise on the same tick as a partial pickup wins', () => {
  const ev = run(DEFAULT_CONFIG, [true, true, false], [
    { tMs: 500, type: 'pir', value: true },
    { tMs: 2500, type: 'switch', index: 0, remaining: false },
    { tMs: 2500, type: 'door', open: true },
  ], 4000);
  expect(ev.filter((e) => e.tMs === 2500).map((e) => e.type === 'state' ? e.state : e.situation)).toEqual(['DOOR_WARNING', 'doorWarning']);
  expect(alerts(ev, 'doorWarning')[0]!.gazeItem).toBe('keys');
});
```

- [ ] **Step 4: 실패 확인**

Run: `pnpm --filter @lamp/behavior-engine test -- stateMachine`
Expected: 첫 번째·세 번째 FAIL(2500/8000에 alert 없음). 두 번째·네 번째는 현재 엔진에서도 PASS여야 한다(회귀 방지용).

- [ ] **Step 5: `tickMissing()` 구현 (D4)**

`stateMachine.ts:119-122`의 `if (!sameList(rem, this.lastRemaining))` 블록 안에서, state 이벤트를 push한 뒤 `const gazedTaken = this.lastGazeItem !== null && !rem.includes(this.lastGazeItem);` 이면 `this.lastGazeItem = rem[0] ?? null; this.alert('missingItem', nowMs, rem, this.lastGazeItem, events); return;` (재알림 타이머는 `alert()`가 `lastAlertStartMs`를 갱신하므로 자동 리셋). 아니면 기존 재알림 검사로 진행. 주석에 "design §3.4 / D4" 표기. `tick()`의 `doorRise` 검사가 먼저이므로 Review Focus 4는 추가 코드 없이 성립해야 한다.

- [ ] **Step 6: 통과 확인**

Run: `pnpm --filter @lamp/behavior-engine test -- stateMachine`
Expected: PASS, 기존 `gaze rotation continues …` 테스트도 그대로 PASS(umbrella는 gaze 대상이므로 wallet 집음은 OLED만).

- [ ] **Step 7: `timeline.test.ts`에 D3+D4 결합 테스트 추가, 통과 확인**

```ts
it('PARTIAL_PICKUP_DURING_ALERT: gaze moves wallet→keys over 400 ms, OLED list shrinks, no jump', () => {
  const t = buildTimeline(DEFAULT_CONFIG, scenario('PARTIAL_PICKUP_DURING_ALERT'));
  expect(trans(t)).toEqual([['CHECKING', 500], ['MISSING', 700], ['MISSING', 2500]]);
  expect(at(t, 2480)).toMatchObject({ pan: 50, tilt: 110, oledText: 'Missing:\nWallet\nKeys' });
  expect(at(t, 2500)).toMatchObject({ pan: 50, tilt: 110, oledText: 'Missing:\nKeys' });
  expect(at(t, 2700).pan).toBe(70);
  expect(at(t, 2900)).toMatchObject({ pan: 90, tilt: 110 });
  expect(at(t, 7900)).toMatchObject({ pan: 90, tilt: 110 }); // pointing holds to 2900 + 5000
  expect(at(t, 8300)).toMatchObject({ pan: 90, tilt: 90 }); // returned to rest, still MISSING
  expect(at(t, 8300).oledText).toBe('Missing:\nKeys');
});
```

Run: `pnpm --filter @lamp/behavior-engine test -- timeline`
Expected: PASS (벡터 테스트는 여전히 Task 3까지 FAIL).

- [ ] **Step 8: Commit**

```bash
git add packages/lamp-schema/src/scenario.ts packages/lamp-schema/test/scenario.test.ts packages/behavior-engine/src/stateMachine.ts packages/behavior-engine/test/stateMachine.test.ts packages/behavior-engine/test/timeline.test.ts
git commit -m "feat(engine): re-alert toward the next item when the gazed item is picked up (D4)"
```

---

### Task 3: 벡터 규칙 단일화 + 13개 벡터 재생성 + README 규칙 3·4

**Files:**
- Create: `packages/behavior-engine/src/vectorConfig.ts`
- Modify: `packages/behavior-engine/src/index.ts`, `packages/behavior-engine/scripts/gen-vectors.ts:37-47`, `packages/behavior-engine/test/vectors.test.ts:11-22`
- Modify: `packages/lamp-schema/vectors/README.md` (형식·엔진 규칙·프리셋 표), `packages/lamp-schema/vectors/*.json` (생성물만)
- Test: `packages/behavior-engine/test/vectors.test.ts`

**Interfaces:**
- Consumes: `buildTimeline`, `SCENARIOS`, `DEFAULT_CONFIG`, `MotionType`, `Situation`.
- Produces: `VECTOR_IDS: readonly string[]` (13개, 순서: `ITEM_MISSING_KEYS__{pointing,nodding,shaking}`, `ALL_PACKED__{…}`, `DOOR_OPEN_WARNING__{…}`, `PICKUP_DURING_ALERT__default`, `TWO_MISSING_REPEAT__default`, `PRESENCE_TIMEOUT_MID_MOTION__default`, `PARTIAL_PICKUP_DURING_ALERT__default`), `vectorConfig(id: string): LampConfig` (`__default` → `DEFAULT_CONFIG` 복제; `__<motion>` → `ALL_PACKED`는 `behaviors.allReady.motion`, 그 외는 `behaviors.missingItem.motion`을 덮어씀), `vectorScenarioId(id: string): ScenarioId` (`__` 앞부분).

- [ ] **Step 1: `vectors.test.ts`를 새 규칙으로 바꿔 실패 확인**

`expectedConfig`를 지우고 `import { VECTOR_IDS, vectorConfig, vectorScenarioId } from '../src/vectorConfig.js'`. 테스트: `files.sort()`가 `VECTOR_IDS.map(id => id + '.json').sort()`와 같다(13개); 각 파일에 대해 `v.config`가 `vectorConfig(v.id)`와, `v.scenario`가 `SCENARIOS[vectorScenarioId(v.id)]`와 같다; 나머지 비교 로직은 그대로.

Run: `pnpm --filter @lamp/behavior-engine test -- vectors`
Expected: FAIL — 모듈 없음.

- [ ] **Step 2: `src/vectorConfig.ts` 구현(순수 TS, Node API 없음)과 `index.ts` export 추가**

`export { VECTOR_IDS, vectorConfig, vectorScenarioId } from './vectorConfig.js';`

- [ ] **Step 3: `gen-vectors.ts`의 두 for 루프를 `for (const id of VECTOR_IDS) vectors.push(makeVector(id, vectorConfig(id), vectorScenarioId(id)));`로 교체**

- [ ] **Step 4: 벡터 재생성 후 전체 테스트**

Run: `pnpm gen && pnpm --filter @lamp/behavior-engine test`
Expected: `wrote 13 vectors`; 전 테스트 PASS. `git status`에 변경된 벡터: `ALL_PACKED__*` 세 개 모두 `config.behaviors.allReady.motion`이 바뀜(`__nodding`은 기본값이 nodding이라 키프레임 동일, `__pointing`·`__shaking`은 키프레임도 변화), `DOOR_OPEN_WARNING__*`(4000 ms 표본의 tilt 90→110; 4500 표본은 본 동작 구간이라 불변), `PICKUP_DURING_ALERT__default`(2500 ms 표본의 tilt 90→110), 신규 `PARTIAL_PICKUP_DURING_ALERT__default.json`. `ITEM_MISSING_KEYS__*`, `TWO_MISSING_REPEAT`, `PRESENCE_TIMEOUT_MID_MOTION`은 **변경 없어야** 한다 — `git diff --stat packages/lamp-schema/vectors`로 확인하고 보고서에 적는다.

- [ ] **Step 5: `vectors/README.md` 갱신**

형식 절의 `id` 설명을 "`<시나리오>__<모션>`(ALL_PACKED는 `allReady.motion`, 그 외는 `missingItem.motion`) 또는 `<시나리오>__default`"로. "엔진 규칙"에 추가:
3. **선점 시 자세 연속 (D3).** 새 알림이 재생 중 모션을 끊거나 rest에서 시작할 때, 400 ms gaze 이동은 직전 틱의 pan·tilt에서 시작한다(진입 틱 f=0 = 직전 자세). LED는 t=0부터 새 spec의 패턴을 따른다. 구현: `buildMotion(…, from)`.
4. **부분 집음 시 gaze 갱신 (D4).** MISSING 중 집어 간 물건이 현재 gaze 대상이면 그 틱에 `evt:state`(MISSING, 새 remaining) 다음 새 missingItem 알림(남은 1순위, 규칙 3으로 이동, 재알림 타이머 리셋). gaze 대상이 아니면 `evt:state`만 내고 OLED 목록만 바뀐다. 구현: `LampStateMachine.tickMissing()`.
프리셋 표에 `PARTIAL_PICKUP_DURING_ALERT | __default | wallet(gaze) 집음 @2500 → keys로 400 ms 이동, 규칙 3·4` 행 추가, `ALL_PACKED` 행의 "확인하는 것"을 "allReady 모션 3종"으로.

- [ ] **Step 6: 전체 검증**

Run: `pnpm lint && pnpm test && pnpm build`
Expected: 모두 PASS.

- [ ] **Step 7: Commit**

```bash
git add packages/behavior-engine/src/vectorConfig.ts packages/behavior-engine/src/index.ts packages/behavior-engine/scripts/gen-vectors.ts packages/behavior-engine/test/vectors.test.ts packages/lamp-schema/vectors/
git commit -m "feat(schema): regenerate 13 golden vectors for D3/D4 and vary allReady motion in ALL_PACKED"
```

---

### Task 4: 펌웨어 파싱 에러 응답 `"parse"` + 라이브러리 버전 고정

**Files:**
- Modify: `firmware/lamp-esp32/src/comm/SerialProtocol.cpp:35-37`
- Modify: `firmware/lamp-esp32/platformio.ini:7-11,18`
- Modify: `firmware/lamp-esp32/README.md` (에러 응답 표가 있으면 `"parse"`로)

**Interfaces:**
- Produces: 파싱 실패 응답 `{"ok":false,"error":"parse"}` (`cmd` 없음, 설계 §4.2).

- [ ] **Step 1: `replyError(nullptr, "invalid JSON")` → `replyError(nullptr, "parse")`**

(native 빌드는 `config/`만 컴파일하므로 자동 테스트 없음. 보고서에 변경 줄을 적는다.)

- [ ] **Step 2: `platformio.ini` lib_deps를 현재 설치된 정확한 버전으로 고정**

`.pio/libdeps/esp32dev` 기준: `bblanchon/ArduinoJson@7.4.3`, `madhephaestus/ESP32Servo@3.2.1`, `adafruit/Adafruit SSD1306@2.5.17`, `adafruit/Adafruit GFX Library@1.13.0`, `fastled/FastLED@3.10.9`; `[env:native]`도 `bblanchon/ArduinoJson@7.4.3`. 캐럿(`^`) 제거.

- [ ] **Step 3: 네이티브 테스트 + ESP32 컴파일로 고정 버전이 해석되는지 확인**

Run: `cd firmware/lamp-esp32 && pio test -e native && pio run -e esp32dev`
Expected: native 22 tests PASS, esp32dev `SUCCESS`. (`pio run`이 네트워크로 버전을 해석하지 못하면 BLOCKED로 보고.)

- [ ] **Step 4: Commit**

```bash
git add firmware/lamp-esp32/src/comm/SerialProtocol.cpp firmware/lamp-esp32/platformio.ini firmware/lamp-esp32/README.md
git commit -m "chore(fw): reply \"parse\" on bad JSON and pin library versions"
```

---

### Task 5: 펌웨어 검증을 스키마와 일치 (`name` 1자 이상, `items[].id` enum)

**Files:**
- Modify: `firmware/lamp-esp32/src/config/ConfigStore.cpp:149,161`
- Test: `firmware/lamp-esp32/test/test_config/test_config.cpp`

**Interfaces:**
- Consumes: `getStr(x, v, minLen, maxLen, asciiOnly, dst, msg)`, `Ctx::fail`, 기존 `replaceOnce(readFixture(), …)` 테스트 패턴.
- Produces: 에러 문자열 `"name invalid"`(빈 name), `"items[].id invalid"`(enum 밖).

- [ ] **Step 1: 실패 테스트 2개 추가 + `RUN_TEST` 등록**

```cpp
void test_reject_empty_name() {
  std::string json = replaceOnce(readFixture(), "\"name\": \"기본 설정\"", "\"name\": \"\"");
  LampConfig c = defaultLampConfig();
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "name"));
  TEST_ASSERT_EQUAL_STRING(defaultLampConfig().name, c.name);  // untouched on failure
}

void test_reject_unknown_item_id() {
  std::string json = replaceOnce(readFixture(), "\"id\": \"keys\"", "\"id\": \"phone\"");
  LampConfig c = defaultLampConfig();
  const char* err = nullptr;
  TEST_ASSERT_FALSE(parseLampConfig(json.c_str(), c, &err));
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_NOT_NULL(strstr(err, "items[].id"));
  TEST_ASSERT_EQUAL_STRING("keys", c.items[1].id);
}
```

(fixture의 `name` 표기는 `test/fixtures/default-config.json`을 열어 정확한 문자열·공백으로 맞춘다. `replaceOnce`가 아무것도 바꾸지 못하면 테스트가 잘못 통과하므로, 치환 전후 문자열이 다른지 `TEST_ASSERT_TRUE(json != readFixture())`를 각 테스트 첫 줄에 넣는다.)

- [ ] **Step 2: 실패 확인**

Run: `cd firmware/lamp-esp32 && pio test -e native`
Expected: 새 2개 FAIL (현재 파서가 둘 다 받아들임).

- [ ] **Step 3: 구현**

`ConfigStore.cpp:149` `getStr(..., 0, ...)` → `getStr(..., 1, ...)`. `:161` 뒤에 `static const char* const kItemIds[] = {"wallet", "keys", "umbrella", "earbuds", "custom"};`(파일 상단 anonymous namespace 또는 static)로 enum 검사 추가, 실패 시 `x.fail("items[].id invalid")`. `LampConfig.h`의 `id[12]`는 그대로(가장 긴 enum "umbrella" 8자).

- [ ] **Step 4: 통과 확인**

Run: `cd firmware/lamp-esp32 && pio test -e native`
Expected: 24 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add firmware/lamp-esp32/src/config/ConfigStore.cpp firmware/lamp-esp32/test/test_config/test_config.cpp
git commit -m "fix(fw): reject empty name and unknown item ids like the schema does"
```

---

### Task 6: 문서 동기화 (계획 목록, 펌웨어 README, 전체 검증)

**Files:**
- Modify: `docs/superpowers/plans/README.md` (이 계획 행 추가, Foundation 행 상태 "병합됨(2026-11-10)")
- Modify: `firmware/lamp-esp32/README.md` (벡터 13개·규칙 3·4 언급이 있으면 갱신; 없으면 변경 없음)
- Modify: `packages/behavior-engine/README.md` (있으면 D3·D4 한 줄; 없으면 생략)

- [ ] **Step 1: 문서 갱신 후 전체 검증**

Run: `export PATH="$HOME/Library/Python/3.9/bin:$PATH"; tools/check.sh`
Expected: `check.sh OK` (schema·engine·web·native 모두 PASS, 엔진 테스트 수는 Foundation 57보다 많아야 함).

- [ ] **Step 2: Commit**

```bash
git add docs/superpowers/plans/README.md firmware/lamp-esp32/README.md packages/behavior-engine/README.md
git commit -m "docs: register the gap round 1 plan and note D3/D4 in package docs"
```

(설계서 §11.1 D3 문구의 LED 명확화와 §3.3 "13개" 확정은 사용자의 설계서 검토가 끝난 뒤 별도 `docs(design)` 커밋으로 처리한다 — 이 계획 밖.)
