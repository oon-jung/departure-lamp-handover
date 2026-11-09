# Departure Assistant Lamp — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the monorepo, the shared `LampConfig` contract, the behavior engine that both the 3D simulation and the firmware must agree with, golden test vectors, compilable web and firmware skeletons, the agent-orchestration files (CLAUDE.md hierarchy, CI), and the hardware BOM, so that the three team tracks can start in parallel in week 2.

**Architecture:** pnpm monorepo. `packages/lamp-schema` (zod → types + JSON Schema + scenario presets + motion constants) is the single source of truth. `packages/behavior-engine` (pure TS: state machine + motion player + timeline builder) implements the spec's rules and emits golden vectors. `apps/web` (Next.js) and `firmware/lamp-esp32` (PlatformIO) are skeletons that consume the contract and compile. Domain packages import no React/DOM/Node APIs.

**Tech Stack:** Node 24, pnpm 10 (via corepack), TypeScript 5 strict, zod 3, zod-to-json-schema, Vitest 2, Next.js 15 + Tailwind + Zustand, PlatformIO (Arduino framework, ESP32), ArduinoJson 7, Unity (native tests).

**Spec:** `docs/02-design/features/departure-assistant-lamp.design.md` (design) and `docs/01-plan/features/departure-assistant-lamp.plan.md` (plan). Section references below (§) point at the design doc unless marked "plan §".

## Global Constraints

- Node ≥ 20 (machine has 24.13.0). pnpm via `corepack enable` (not installed yet). PlatformIO via `python3 -m pip install --user platformio` (not installed yet).
- TypeScript `strict: true`. ESLint + Prettier. Components PascalCase, hooks `useXxx`, constants UPPER_SNAKE (§12).
- Time fields end in `Ms`, angle fields end in `Deg` or are documented as degrees 0..180 (§12).
- `packages/*` must not import `react`, `next`, DOM globals, or Node built-ins (§11). Enforce with an ESLint `no-restricted-imports` rule.
- Schema limits (§3.1): `items` length 1..3, `switchIndex` unique per config, `oledLabel` matches `^[\x20-\x7E]{1,10}$`, `repeat` 1..5, `durationMs` 500..10000, `checkDelayMs` 0..3000, `led.brightness` 0..100, all angles 0..180 integers.
- Physical meaning (§3.0): switch pressed = item **remaining** (being forgotten); released = **taken**.
- UI copy is Korean; `oledLabel` is ASCII (§5.4). Default labels: 지갑/Wallet, 열쇠/Keys, 우산/Umbrella.
- Tick is 20 ms in both engine and firmware (§3.3). Keyframe `led` is an integer 0..100 (§3.3).
- Commits follow Conventional Commits with scope: `feat(schema): …`, `feat(engine): …`, `feat(web): …`, `feat(fw): …`, `chore(repo): …`, `docs: …`.
- ArduinoJson 7.x `JsonDocument` only (§4.2).

## Review Focus

Inputs the spec implies but no task's tests would otherwise exercise, most likely to bite first. Each has a test pinned in the owning task.

1. **Scenario events out of `tMs` order or after `endMs`** — `buildTimeline` must sort events and ignore those after `endMs`, not silently misfire. (Task 5, test `sorts_out_of_order_events`)
2. **All slots disabled or `initialRemaining` only on disabled slots** — disabled slots never count as remaining; CHECKING with zero enabled-remaining goes to ALL_READY. (Task 3, test `ignores_disabled_slots`)
3. **Shake/nod amplitude pushes a servo past 0..180** — gaze 170° + 25°×1.4 = 205°; keyframes must clamp to 0..180. (Task 4, test `clamps_servo_angles`)
4. **`repeatIntervalMs` shorter than the behavior's total length** — the next MISSING re-alert starts at `max(lastStart + repeatIntervalMs, lastStart + totalMs)`, never overlapping. (Task 3, test `realert_waits_for_behavior_end`)
5. **Door opens while IDLE with items remaining and no PIR seen** — DOOR_WARNING fires anyway (§3.4); with zero remaining it is ignored. (Task 3, tests `door_in_idle_with_remaining_warns`, `door_with_nothing_remaining_ignored`)

---

### Task 1: Monorepo scaffold

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitignore`, `.editorconfig`, `.npmrc`, `.prettierrc`, `eslint.config.mjs`, `README.md`
- Create: `packages/.gitkeep`, `apps/.gitkeep`, `firmware/.gitkeep`, `hardware/.gitkeep`, `tools/.gitkeep`

**Interfaces:**
- Produces: workspace globs `apps/*`, `packages/*`; root scripts `pnpm test` (= `pnpm -r --if-present test`), `pnpm build`, `pnpm lint`, `pnpm gen` (= `pnpm -r --if-present gen`); `tsconfig.base.json` with `strict`, `module: ESNext`, `moduleResolution: Bundler`, `target: ES2022`; ESLint flat config exporting a `domainRestrictions` rule block that forbids importing `react`, `react-dom`, `next`, `next/*`, `node:*`, `fs`, `path` (used by Task 2/3 package configs).

- [ ] **Step 1: Enable pnpm and verify**

Run: `corepack enable && corepack prepare pnpm@latest-10 --activate && pnpm --version`
Expected: prints `10.x.x`

- [ ] **Step 2: Write root files**

`package.json`: `"name": "departure-lamp"`, `"private": true`, `"packageManager": "pnpm@10.x.x"` (the exact version printed), `"engines": {"node": ">=20"}`, scripts above, devDependencies `typescript@^5.6`, `eslint@^9`, `prettier@^3`, `@eslint/js`, `typescript-eslint`, `vitest@^2`. `pnpm-workspace.yaml` lists `apps/*`, `packages/*`. `.gitignore` covers `node_modules`, `.next`, `dist`, `.pio`, `.env*` (but keep `.env.example`), `*.log`, `.DS_Store`. `.npmrc`: `auto-install-peers=true`. README: one paragraph (Korean) + links to the three docs.

- [ ] **Step 3: Install and verify empty workspace runs**

Run: `pnpm install && pnpm test && pnpm lint`
Expected: install succeeds; `pnpm test` exits 0 with no packages; lint exits 0.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore(repo): scaffold pnpm monorepo with shared tsconfig and eslint"
```

---

### Task 2: `@lamp/schema` — LampConfig contract, defaults, constants, scenarios, JSON Schema

**Files:**
- Create: `packages/lamp-schema/package.json`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`
- Create: `packages/lamp-schema/src/config.ts`, `src/constants.ts`, `src/scenario.ts`, `src/defaults.ts`, `src/index.ts`
- Create: `packages/lamp-schema/scripts/gen-json-schema.ts`
- Create (generated, committed): `packages/lamp-schema/schema/lamp-config.schema.json`, `schema/lamp-plan-input.schema.json`, `schema/default-config.json`
- Test: `packages/lamp-schema/test/config.test.ts`, `test/scenario.test.ts`, `test/generated.test.ts`

**Interfaces:**
- Produces (all exported from `@lamp/schema`):
  - zod schemas `LampConfigSchema`, `LampPlanInputSchema`, `ItemSlotSchema`, `BehaviorSpecSchema`, `ScenarioSchema`, `ScenarioEventSchema`; inferred types `LampConfig`, `LampPlanInput`, `ItemSlot`, `ItemId`, `BehaviorSpec`, `MotionType`, `Intensity`, `LedPattern`, `Scenario`, `ScenarioEvent`, `Situation = 'missingItem' | 'allReady' | 'doorWarning'`.
  - `DEFAULT_CONFIG: LampConfig` (values below).
  - `MOTION_CONSTANTS` and `INTENSITY_SCALE` (values below).
  - `SCENARIOS: Record<ScenarioId, Scenario>` with `ScenarioId = 'ITEM_MISSING_KEYS' | 'ALL_PACKED' | 'DOOR_OPEN_WARNING' | 'PICKUP_DURING_ALERT' | 'TWO_MISSING_REPEAT'`.
  - `mergePlanIntoConfig(plan: LampPlanInput, current: LampConfig | null): LampConfig` — returns `{...plan, schemaVersion: 1, calibration: current?.calibration ?? DEFAULT_CONFIG.calibration}` validated.
  - Package `exports` also expose `./schema/*.json`.

Fixed values (§3.1, §3.3):

```ts
// constants.ts
export const MOTION_CONSTANTS = {
  tickMs: 20, gazeMoveMs: 400, returnMs: 400,
  nodDepthDeg: 20, nodCycleMs: 600,
  shakeAmpDeg: 25, shakeHalfCycleMs: 250,
  tapDeg: 8, tapMs: 200, tapIntervalMs: 1000,
  pulsePeriodMs: 1200, pulseMinPct: 20, blinkMs: 300, blinkHighMs: 150,
  debounceMs: 30,
} as const;
export const INTENSITY_SCALE = {
  low:    { amp: 0.6, speed: 0.8, led: 0.7 },
  medium: { amp: 1.0, speed: 1.0, led: 1.0 },
  high:   { amp: 1.4, speed: 1.3, led: 1.0 },
} as const;
```

`DEFAULT_CONFIG`: `name: '기본 설정'`; items `[wallet(switchIndex 0, '지갑', 'Wallet'), keys(1, '열쇠', 'Keys'), umbrella(2, '우산', 'Umbrella')]` all enabled; `behaviors.missingItem = {pointing, medium, repeat 2, durationMs 5000, led {80, pulse}, showReasonOnOled true}`; `allReady = {nodding, medium, 2, 2500, {60, steady}, true}`; `doorWarning = {shaking, high, 3, 4000, {100, blink}, true}`; `timing = {checkDelayMs 200, repeatIntervalMs 15000, presenceTimeoutMs 20000, pirCooldownMs 3000}`; `idle.ledBrightness 30`; `calibration.pan = {rest 90, user 90, slots [50, 90, 130]}`, `calibration.tilt = {rest 90, down 110}`.

Scenario presets exactly as the §3.2 table, with `endMs`: ITEM_MISSING_KEYS 8000, ALL_PACKED 6000, DOOR_OPEN_WARNING 12000, PICKUP_DURING_ALERT 8000, TWO_MISSING_REPEAT 24000. PIR `on` at 500 in all; PIR stays on (no off event) except ALL_PACKED which has `pir off @3000`.

- [ ] **Step 1: Write failing tests**

`test/config.test.ts`:
```ts
it('default config validates', () => expect(LampConfigSchema.safeParse(DEFAULT_CONFIG).success).toBe(true));
it('rejects non-ascii oledLabel', () => expect(ItemSlotSchema.safeParse({...DEFAULT_CONFIG.items[0], oledLabel: '지갑'}).success).toBe(false));
it('rejects oledLabel longer than 10', ...'ABCDEFGHIJK'...);
it('rejects duplicate switchIndex', ...two items both switchIndex 0...);
it('rejects 4 items and 0 items', ...);
it('rejects durationMs 499 and 10001, repeat 0 and 6, checkDelayMs 3001, pan 181', ...);
it('plan input has no calibration key', () => expect(Object.keys(LampPlanInputSchema.shape)).not.toContain('calibration'));
it('mergePlanIntoConfig keeps current calibration', () => { const cur = {...DEFAULT_CONFIG, calibration: {...DEFAULT_CONFIG.calibration, pan: {...DEFAULT_CONFIG.calibration.pan, user: 45}}}; const plan = LampPlanInputSchema.parse(DEFAULT_CONFIG); expect(mergePlanIntoConfig(plan, cur).calibration.pan.user).toBe(45); });
it('mergePlanIntoConfig falls back to default calibration when current is null', ...);
```
`test/scenario.test.ts`: every preset parses; events are `tMs`-ascending and `< endMs`; `ITEM_MISSING_KEYS.initialRemaining` equals `[false, true, false]`.
`test/generated.test.ts`: `schema/lamp-config.schema.json` deep-equals `zodToJsonSchema(LampConfigSchema, 'LampConfig')`; same for plan input; `schema/default-config.json` deep-equals `DEFAULT_CONFIG` (so a stale generated file fails CI).

- [ ] **Step 2: Run tests, verify they fail**

Run: `pnpm --filter @lamp/schema test`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement `src/config.ts`, `src/constants.ts`, `src/defaults.ts`, `src/scenario.ts`, `src/index.ts`**

Use `z.object(...).strict()`. Uniqueness of `switchIndex` and `items.length` 1..3 via `superRefine` on the `items` array. `LampPlanInputSchema = LampConfigSchema.omit({ calibration: true, schemaVersion: true })`. Angles `z.number().int().min(0).max(180)`.

- [ ] **Step 4: Implement `scripts/gen-json-schema.ts` and `gen` script**

Uses `zod-to-json-schema`; writes the three files under `schema/` with 2-space JSON and trailing newline. `package.json` scripts: `"gen": "tsx scripts/gen-json-schema.ts"`, `"test": "vitest run"`, `"build": "tsc -p tsconfig.json"`. Run `pnpm --filter @lamp/schema gen`.

- [ ] **Step 5: Run tests, verify they pass**

Run: `pnpm --filter @lamp/schema test && pnpm --filter @lamp/schema build && pnpm --filter @lamp/schema lint`
Expected: all PASS; lint passes with the domain import restrictions enabled.

- [ ] **Step 6: Commit**

```bash
git add packages/lamp-schema
git commit -m "feat(schema): add LampConfig contract, defaults, motion constants, scenarios, generated JSON Schema"
```

---

### Task 3: `@lamp/behavior-engine` — state machine

**Files:**
- Create: `packages/behavior-engine/package.json`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`
- Create: `packages/behavior-engine/src/types.ts`, `src/stateMachine.ts`, `src/index.ts`
- Test: `packages/behavior-engine/test/stateMachine.test.ts`

**Interfaces:**
- Consumes: `LampConfig`, `ItemSlot`, `ItemId`, `Situation`, `MOTION_CONSTANTS`, `INTENSITY_SCALE` from `@lamp/schema` (workspace dep `"@lamp/schema": "workspace:*"`).
- Produces (`src/types.ts`):
  ```ts
  export type LampState = 'IDLE' | 'CHECKING' | 'ALL_READY' | 'MISSING' | 'DOOR_WARNING';
  export interface SensorSnapshot { pir: boolean; remaining: [boolean, boolean, boolean]; door: boolean; }
  export type MachineEvent =
    | { type: 'state'; tMs: number; state: LampState; remaining: ItemId[] }
    | { type: 'alert'; tMs: number; situation: Situation; remaining: ItemId[]; gazeItem: ItemId | null };
  export interface Keyframe { tMs: number; pan: number; tilt: number; led: number; oledText: string | null; }
  ```
  (`src/stateMachine.ts`):
  ```ts
  export function behaviorTotalMs(spec: BehaviorSpec): number; // gazeMoveMs + durationMs + returnMs
  export function remainingItems(config: LampConfig, remaining: [boolean,boolean,boolean]): ItemId[]; // enabled items whose switch is remaining, in priority order
  export class LampStateMachine {
    constructor(config: LampConfig, options?: { armed?: boolean });
    readonly state: LampState;
    setArmed(armed: boolean): void;
    tick(nowMs: number, sensors: SensorSnapshot): MachineEvent[];
  }
  ```
- Rules implemented (§3.4): PIR rising edge in IDLE (and `nowMs - lastIdleEntryAlertMs >= pirCooldownMs`) → CHECKING; after `checkDelayMs` read remaining → ALL_READY (alert `allReady`, gazeItem null) or MISSING (alert `missingItem`, gazeItem = first remaining). ALL_READY → IDLE after `behaviorTotalMs(allReady)`. MISSING: re-alert at `max(lastAlertStart + repeatIntervalMs, lastAlertStart + behaviorTotalMs(missingItem))`, gazeItem rotates through remaining; `presenceTimeoutMs` after last `pir === true` tick → IDLE. In MISSING, if remaining becomes empty → ALL_READY alert → IDLE; if it changes but non-empty → emit `state` event with new remaining (no new alert). Door open (rising edge) with remaining non-empty from any state except DOOR_WARNING → DOOR_WARNING alert (gazeItem = first remaining) → IDLE after `behaviorTotalMs(doorWarning)`; with empty remaining → ignored. When `armed === false`, `tick` returns `[]` and the state stays. No debounce in the engine (firmware-only).

- [ ] **Step 1: Write failing tests** (`test/stateMachine.test.ts`, helper `run(config, events, endMs)` that feeds a `SensorSnapshot` per 20 ms tick and collects events)

```ts
it('missing keys: IDLE→CHECKING@500→MISSING@700 with gaze keys', ...) // checkDelayMs 200 → transition at 700 (±20)
it('all packed: →ALL_READY@700 → IDLE after 400+2500+400', ...) // IDLE at 4000 (±20)
it('door open during MISSING preempts to DOOR_WARNING then IDLE after 400+4000+400', ...)
it('pickup during alert: remaining→[] → ALL_READY alert at that tick', ...)
it('two missing: first alert gaze wallet, re-alert at 15000 gaze keys', ...)
it('realert_waits_for_behavior_end', () => /* repeatIntervalMs 1000, durationMs 5000 → first alert at 700, totalMs 5800 → second alert at 6500, not 1700 */)
it('ignores_disabled_slots', () => /* wallet disabled & remaining → ALL_READY */)
it('door_in_idle_with_remaining_warns', ...)
it('door_with_nothing_remaining_ignored', ...)
it('pir cooldown: second rising edge within 3000ms of returning to IDLE is ignored', ...)
it('presence timeout: MISSING → IDLE 20000ms after last pir true', ...)
it('disarmed machine emits nothing and stays IDLE', ...)
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `pnpm --filter @lamp/behavior-engine test`
Expected: FAIL — `LampStateMachine` not defined.

- [ ] **Step 3: Implement `src/types.ts`, `src/stateMachine.ts`, `src/index.ts`**

Keep per-state timers as `number | null` fields (`stateEnteredMs`, `lastAlertStartMs`, `lastPirTrueMs`, `lastIdleEntryMs`), previous `pir`/`door` for edge detection, and a `gazeCursor` index for rotation.

- [ ] **Step 4: Run tests, verify they pass**

Run: `pnpm --filter @lamp/behavior-engine test`
Expected: PASS (12 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/behavior-engine
git commit -m "feat(engine): add LampStateMachine implementing states 1-4 with re-alert, preempt, timeout"
```

---

### Task 4: `@lamp/behavior-engine` — gaze and motion player

**Files:**
- Create: `packages/behavior-engine/src/gaze.ts`, `src/motion.ts`, `src/led.ts`
- Modify: `packages/behavior-engine/src/index.ts`
- Test: `packages/behavior-engine/test/motion.test.ts`, `test/led.test.ts`

**Interfaces:**
- Consumes: Task 3 types; `MOTION_CONSTANTS`, `INTENSITY_SCALE`, `BehaviorSpec`, `LampConfig` from `@lamp/schema`.
- Produces:
  ```ts
  // gaze.ts
  export interface Pose { pan: number; tilt: number }
  export function restPose(config: LampConfig): Pose;
  export function resolveGaze(config: LampConfig, situation: Situation, gazeItem: ItemId | null): Pose;
  // missingItem/doorWarning → pan = slots[item.switchIndex], tilt = down; allReady → pan = user, tilt = rest; gazeItem null in missing/door → rest pan, tilt down
  // led.ts
  export function ledAt(spec: BehaviorSpec, tSinceStartMs: number): number; // 0..100 int, applies INTENSITY_SCALE[...].led and pattern (steady/pulse/blink; blink period blinkHighMs when intensity high)
  // motion.ts
  export function buildMotion(config: LampConfig, situation: Situation, gazeItem: ItemId | null, startMs: number, oledText: string | null): Keyframe[];
  // one keyframe per tick from startMs to startMs + behaviorTotalMs(spec) inclusive of the return segment; angles clamped 0..180 and rounded to integers; ease-in-out on gaze move and return; after return, led = idle brightness, oledText as passed (timeline decides clearing)
  export function oledTextFor(config: LampConfig, situation: Situation, remaining: ItemId[]): string | null;
  // missingItem/doorWarning with showReasonOnOled: "Missing:\n" + oledLabels joined by "\n"; allReady: "All set!"; otherwise null
  ```

- [ ] **Step 1: Write failing tests**

`test/motion.test.ts` (using `DEFAULT_CONFIG` and `MOTION_CONSTANTS`):
```ts
it('pointing at keys reaches slots[1]=90 and tilt down=110 at t=400 and holds until duration end', ...)
it('nodding on allReady: pan=user, tilt dips to rest+20*sign(down-rest)=110 at half-cycle (t=400+300)', ...)
it('nodding sign flips when down < rest', () => /* calibration tilt {rest 90, down 70} → dips to 70 */)
it('shaking high: amplitude 25*1.4=35 around gaze pan, half-cycle 250/1.3≈192ms', ...)
it('clamps_servo_angles', () => /* slots[1]=170 shaking high → max pan 180, never 205 */)
it('returns to rest pose and idle led by the last keyframe', ...)
it('keyframes are exactly every 20ms from startMs to startMs+totalMs', ...)
it('repeat count exceeding durationMs is truncated at durationMs', () => /* nodding repeat 5, durationMs 500 */)
```
`test/led.test.ts`: steady → `brightness*ledScale`; pulse at t=0 equals max, at half period equals `pulseMinPct`-floored value; blink medium toggles every 300 ms, high every 150 ms; low intensity scales 80 → 56.

- [ ] **Step 2: Run tests, verify they fail**

Run: `pnpm --filter @lamp/behavior-engine test test/motion.test.ts test/led.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement `src/gaze.ts`, `src/led.ts`, `src/motion.ts`; export from `src/index.ts`**

Segment structure in `buildMotion`: `[gazeMove 400ms] [main: durationMs] [return 400ms]`. Main segment per motion: `pointing` holds gaze, with taps of `tapDeg*amp` on tilt at `tapIntervalMs/speed` intervals, `repeat-1` times, `tapMs` each; `nodding` sine-shaped dips of `nodDepthDeg*amp` with cycle `nodCycleMs/speed`, `repeat` cycles; `shaking` triangle/sine pan oscillation of `shakeAmpDeg*amp` with half-cycle `shakeHalfCycleMs/speed`, `repeat` full cycles; `none` holds gaze. Any oscillation that would extend past `durationMs` is cut. Easing: `t<0.5 ? 2t² : 1-(-2t+2)²/2`.

- [ ] **Step 4: Run tests, verify they pass**

Run: `pnpm --filter @lamp/behavior-engine test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/behavior-engine
git commit -m "feat(engine): add gaze resolution, LED patterns and tick-sampled motion player"
```

---

### Task 5: `@lamp/behavior-engine` — timeline builder and golden vectors

**Files:**
- Create: `packages/behavior-engine/src/timeline.ts`, `scripts/gen-vectors.ts`
- Create (generated, committed): `packages/lamp-schema/vectors/*.json` (11 files), `packages/lamp-schema/vectors/README.md`
- Modify: `packages/behavior-engine/src/index.ts`, `packages/behavior-engine/package.json` (add `gen` script)
- Test: `packages/behavior-engine/test/timeline.test.ts`, `test/vectors.test.ts`

**Interfaces:**
- Consumes: Tasks 3–4; `Scenario`, `SCENARIOS`, `ScenarioEvent` from `@lamp/schema`.
- Produces:
  ```ts
  export interface Timeline { stateTransitions: { tMs: number; state: LampState; remaining: ItemId[] }[]; keyframes: Keyframe[]; endMs: number; }
  export function buildTimeline(config: LampConfig, scenario: Scenario): Timeline;
  // ticks 0..endMs step 20; applies events with tMs <= now (sorted; events > endMs ignored); feeds LampStateMachine; on 'alert' replaces keyframes from that tMs onward with buildMotion output; between motions emits rest pose + idle led; oledText persists while state is MISSING and clears on IDLE/ALL_READY entry
  export interface Vector { id: string; config: LampConfig; scenario: Scenario; tolerance: { angleDeg: 2; timeMs: 40 }; expected: { stateTransitions: Timeline['stateTransitions']; keyframes: Keyframe[] /* sampled every 500 ms plus at every transition tMs */ }; }
  ```
- Vector ids: `${scenarioId}__${missingMotion}` for the 3 persona scenarios × `missingItem.motion ∈ {pointing, nodding, shaking}` (9), plus `PICKUP_DURING_ALERT__default`, `TWO_MISSING_REPEAT__default` (DEFAULT_CONFIG). `vectors/README.md` documents the format and tolerances for the firmware team (§3.3).

- [ ] **Step 1: Write failing tests**

`test/timeline.test.ts`:
```ts
it('ITEM_MISSING_KEYS: transitions IDLE→CHECKING@500→MISSING@700; keyframe at 1100 has pan 90 tilt 110; oledText "Missing:\nKeys" persists at 7000', ...)
it('DOOR_OPEN_WARNING: DOOR_WARNING@4000, IDLE@4000+400+4000+400=8800, oled null after 8800', ...)
it('ALL_PACKED: oled "All set!" during ALL_READY, null after IDLE', ...)
it('sorts_out_of_order_events', () => /* events [door@4000, pir@500] given reversed → same transitions as sorted */)
it('ignores events after endMs', ...)
it('keyframes length === endMs/20 + 1 and tMs strictly increasing', ...)
```
`test/vectors.test.ts`: for each file in `packages/lamp-schema/vectors/*.json`, rebuild the timeline from `config`+`scenario` and assert `stateTransitions` deep-equal and every expected keyframe matches within tolerance.

- [ ] **Step 2: Run tests, verify they fail**

Run: `pnpm --filter @lamp/behavior-engine test test/timeline.test.ts`
Expected: FAIL — `buildTimeline` not defined.

- [ ] **Step 3: Implement `src/timeline.ts`, then `scripts/gen-vectors.ts`; add `"gen": "tsx scripts/gen-vectors.ts"`; run `pnpm --filter @lamp/behavior-engine gen`**

- [ ] **Step 4: Run tests, verify they pass**

Run: `pnpm test`
Expected: schema and engine suites PASS, including 11 vector files.

- [ ] **Step 5: Commit**

```bash
git add packages/behavior-engine packages/lamp-schema/vectors
git commit -m "feat(engine): add timeline builder and 11 golden test vectors shared with firmware"
```

---

### Task 6: Firmware skeleton — PlatformIO project, config struct, native contract test

**Files:**
- Create: `firmware/lamp-esp32/platformio.ini`, `src/main.cpp`, `src/config/LampConfig.h`, `src/config/ConfigStore.h`, `src/config/ConfigStore.cpp`, `src/comm/SerialProtocol.h`, `src/comm/SerialProtocol.cpp`, `README.md`, `.gitignore` (`.pio/`)
- Create: `firmware/lamp-esp32/test/fixtures/default-config.json` (copied by Task 2's `gen` — add a copy step to `packages/lamp-schema/scripts/gen-json-schema.ts` writing this path too)
- Test: `firmware/lamp-esp32/test/test_config/test_config.cpp`

**Interfaces:**
- Consumes: `schema/default-config.json` field names exactly as §3.1.
- Produces:
  ```cpp
  // LampConfig.h — mirrors §3.1 with fixed arrays
  struct ItemSlot { char id[12]; char label[32]; char oledLabel[11]; bool enabled; uint8_t switchIndex; };
  struct LedSpec { uint8_t brightness; enum class Pattern : uint8_t { Steady, Pulse, Blink } pattern; };
  struct BehaviorSpec { enum class Motion : uint8_t { Pointing, Nodding, Shaking, None } motion; enum class Intensity : uint8_t { Low, Medium, High } intensity; uint8_t repeat; uint16_t durationMs; LedSpec led; bool showReasonOnOled; };
  struct LampConfig { uint8_t schemaVersion; char name[32]; uint8_t itemCount; ItemSlot items[3]; BehaviorSpec missingItem, allReady, doorWarning; uint16_t checkDelayMs; uint16_t repeatIntervalMs; uint16_t presenceTimeoutMs; uint16_t pirCooldownMs; uint8_t idleLedBrightness; uint8_t panRest, panUser, panSlots[3], tiltRest, tiltDown; };
  LampConfig defaultLampConfig();
  // ConfigStore.h
  bool parseLampConfig(const char* json, LampConfig& out, const char** error); // ArduinoJson 7 JsonDocument; validates ranges from Global Constraints; error points to a static string
  void serializeLampConfig(const LampConfig& cfg, Print& out);
  // (NVS load/save declared, implemented only for esp32dev env behind #ifdef ARDUINO_ARCH_ESP32)
  // SerialProtocol.h
  void serialProtocolBegin();                 // Serial.setRxBufferSize(4096) BEFORE Serial.begin(115200); prints {"evt":"boot","fw":"0.1.0","configLoaded":bool}
  void serialProtocolPoll(LampConfig& cfg);   // reads full lines; ignores non-JSON lines; handles ping / setConfig / getConfig (§4.2); others → {"ok":false,"error":"unknown cmd"}
  ```
- `platformio.ini`: `[env:esp32dev]` board `esp32dev`, framework `arduino`, `monitor_speed = 115200`, `lib_deps = bblanchon/ArduinoJson@^7.2, madhephaestus/ESP32Servo@^3.0, adafruit/Adafruit SSD1306@^2.5, adafruit/Adafruit GFX Library@^1.11, fastled/FastLED@^3.9`; `[env:native]` platform `native`, `test_framework = unity`, `lib_deps = bblanchon/ArduinoJson@^7.2`, `build_flags = -std=c++17 -DNATIVE_TEST`, `build_src_filter = +<config/>` (exclude Arduino-only files from native).

- [ ] **Step 1: Install PlatformIO and verify**

Run: `python3 -m pip install --user platformio && export PATH="$HOME/.local/bin:$HOME/Library/Python/3.13/bin:$PATH" && pio --version`
Expected: prints `PlatformIO Core, version 6.x`.

- [ ] **Step 2: Write failing native test**

`test/test_config/test_config.cpp` (Unity): read `test/fixtures/default-config.json` from disk (native only, via `std::ifstream` relative to the project dir using `PIO` env `PROJECT_DIR`), call `parseLampConfig`, assert `itemCount == 3`, `items[1].oledLabel == "Keys"`, `items[1].switchIndex == 1`, `missingItem.motion == Pointing`, `doorWarning.led.pattern == Blink`, `checkDelayMs == 200`, `panSlots[2] == 130`, `tiltDown == 110`. Second test: a JSON with `oledLabel` of 11 chars fails with error containing `oledLabel`. Third: `durationMs: 400` fails. Fourth: round-trip `serializeLampConfig` → `parseLampConfig` equals.

- [ ] **Step 3: Run native test, verify it fails**

Run: `cd firmware/lamp-esp32 && pio test -e native`
Expected: build error — `parseLampConfig` undefined.

- [ ] **Step 4: Implement `LampConfig.h`, `ConfigStore.{h,cpp}`, `SerialProtocol.{h,cpp}`, `main.cpp`**

`main.cpp`: `setup()` loads config (NVS if present else default), `serialProtocolBegin()`; `loop()` calls `serialProtocolPoll(cfg)` every iteration and a 20 ms tick stub `onTick()` (empty for now, documented as the hook for Plan 4). No `delay()` in `loop()`.

- [ ] **Step 5: Run native test and ESP32 build, verify both pass**

Run: `cd firmware/lamp-esp32 && pio test -e native && pio run -e esp32dev`
Expected: `4 Tests 0 Failures`; esp32dev build `SUCCESS` (first run downloads the toolchain; allow 10 minutes).

- [ ] **Step 6: Commit**

```bash
git add firmware/lamp-esp32 packages/lamp-schema/scripts
git commit -m "feat(fw): scaffold PlatformIO project with LampConfig parsing, serial protocol skeleton, native contract test"
```

---

### Task 7: Web skeleton — Next.js app, store, 4-step wizard shell, `/api/plan` stub

**Files:**
- Create: `apps/web/` via create-next-app, then `src/store/useLampStore.ts`, `src/components/Stepper.tsx`, `src/app/layout.tsx` (modify), `src/app/page.tsx` (redirect to `/chat`), `src/app/chat/page.tsx`, `src/app/customize/page.tsx`, `src/app/simulate/page.tsx`, `src/app/apply/page.tsx`, `src/app/api/plan/route.ts`, `src/lib/planRequest.ts`, `.env.example`, `vitest.config.ts`
- Test: `apps/web/test/useLampStore.test.ts`, `apps/web/test/planRoute.test.ts`

**Interfaces:**
- Consumes: `LampConfig`, `LampConfigSchema`, `LampPlanInputSchema`, `DEFAULT_CONFIG`, `mergePlanIntoConfig` from `@lamp/schema`.
- Produces:
  ```ts
  // src/store/useLampStore.ts (zustand + persist to localStorage key 'lamp-config-v1')
  interface LampStore { config: LampConfig; setConfig(next: LampConfig): void; updateConfig(patch: (c: LampConfig) => LampConfig): void; resetConfig(): void; }
  export const useLampStore: UseBoundStore<StoreApi<LampStore>>;
  // src/lib/planRequest.ts
  export const PlanRequestSchema = z.object({ messages: z.array(z.object({ role: z.enum(['user','assistant']), content: z.string().min(1) })).min(1), currentConfig: LampConfigSchema.nullable() });
  export const PlanResponseSchema = z.object({ assistantMessage: z.string(), config: LampConfigSchema.nullable(), configChanged: z.boolean() });
  // src/app/api/plan/route.ts — POST: validates body (400 on failure), returns stub { assistantMessage: '기본 설정을 제안드릴게요. (AI 연동은 Plan 2에서)', config: mergePlanIntoConfig(DEFAULT_CONFIG, currentConfig), configChanged: true }
  ```
- Routes render a Korean heading, the `Stepper` (7 steps from plan §2.1 mapped to 4 routes, current step highlighted), and a placeholder card. `/customize` shows `config.name` and item labels from the store to prove wiring.

- [ ] **Step 1: Scaffold Next.js app**

Run from repo root: `pnpm dlx create-next-app@latest apps/web --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-pnpm --no-turbopack --skip-install` then `pnpm --filter web add zustand "@lamp/schema@workspace:*" "@lamp/behavior-engine@workspace:*" && pnpm --filter web add -D vitest @vitejs/plugin-react jsdom`. Set `"name": "web"` in `apps/web/package.json`. Add `transpilePackages: ['@lamp/schema', '@lamp/behavior-engine']` to `next.config.ts`.

- [ ] **Step 2: Write failing tests**

`test/useLampStore.test.ts`: initial `config` deep-equals `DEFAULT_CONFIG`; `updateConfig` changing `name` persists to `localStorage['lamp-config-v1']` (jsdom); `resetConfig` restores default.
`test/planRoute.test.ts`: `POST` with `{messages: [], currentConfig: null}` → 400; with one user message → 200, body parses with `PlanResponseSchema`, `config.calibration` equals `currentConfig.calibration` when provided with `pan.user = 45`.

- [ ] **Step 3: Run tests, verify they fail**

Run: `pnpm --filter web test`
Expected: FAIL — modules not found.

- [ ] **Step 4: Implement store, Stepper, pages, route, `.env.example` (`ANTHROPIC_API_KEY=` placeholder with a comment that Plan 2 uses it)**

- [ ] **Step 5: Run tests, lint and build**

Run: `pnpm --filter web test && pnpm --filter web lint && pnpm --filter web build`
Expected: tests PASS; build succeeds listing `/chat`, `/customize`, `/simulate`, `/apply`, `/api/plan`.

- [ ] **Step 6: Commit**

```bash
git add apps/web pnpm-lock.yaml
git commit -m "feat(web): scaffold Next.js wizard shell with persisted LampConfig store and /api/plan stub"
```

---

### Task 8: Agent orchestration — CLAUDE.md hierarchy, CI, check script, PDCA status, docs index

**Files:**
- Create: `CLAUDE.md`, `apps/web/CLAUDE.md`, `firmware/CLAUDE.md`, `packages/CLAUDE.md`
- Create: `.github/workflows/ci.yml`, `tools/check.sh`
- Create: `docs/README.md`, `docs/superpowers/plans/README.md`
- Modify: `docs/.pdca-status.json`

**Interfaces:**
- Produces: `tools/check.sh` (exit non-zero on any failure) running `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm test`, `pnpm build`, `(cd firmware/lamp-esp32 && pio test -e native)`, and, when `FULL=1`, `pio run -e esp32dev`. CI runs the same on `push` and `pull_request` (ubuntu-latest, Node 22 via `actions/setup-node`, pnpm via `pnpm/action-setup`, Python 3.12 + `pip install platformio`, cache `~/.platformio`).

Root `CLAUDE.md` content (Korean, ≤ 120 lines): project one-liner and links to plan/design/this plan; **contract-first rule** (change `@lamp/schema` → run `pnpm gen` → update vectors → update `firmware/.../LampConfig.h` in the same PR); layer rule (§11) and the ESLint restriction; commands (`pnpm test`, `pnpm gen`, `tools/check.sh`); commit convention; Korean UI copy / ASCII OLED; TDD expectation (test first, as this plan does); PDCA: features and where docs live, run `/pdca analyze <feature>` after each track milestone; "when touching `apps/web/src/app/api/plan`, load the `claude-api` skill first"; the §3.0 physical meaning sentence verbatim; team tracks table from plan §9 with the directory each owns; Orca/worktree note: one branch per track (`feat/web-*`, `feat/sim-*`, `feat/fw-*`), `main` always passes `tools/check.sh`.

Area files: `apps/web/CLAUDE.md` (App Router, Zustand store is the only config owner, R3F lives under `src/features/simulate`, Web Serial under `src/lib/transport`, no `calibration` in AI tool schema); `firmware/CLAUDE.md` (20 ms tick, no `delay()` in loop, `JsonDocument` only, `Serial.setRxBufferSize(4096)` before `begin`, pin map table from §6.1, mock mode first, vectors path); `packages/CLAUDE.md` (pure TS, no React/DOM/Node, every rule change needs a vector regen + README note).

`docs/.pdca-status.json`: set feature `departure-assistant-lamp.phase = "do"`, add features `foundation` (phase `do`, design = this plan), `web-app`, `simulation`, `firmware` (phase `plan`, blockedBy `foundation`).

`docs/superpowers/plans/README.md`: lists this plan and the three follow-on plans (section below) with status.

- [ ] **Step 1: Write `tools/check.sh` and run it**

Run: `chmod +x tools/check.sh && tools/check.sh`
Expected: exits 0 (all previous tasks green).

- [ ] **Step 2: Write the four CLAUDE.md files, `ci.yml`, `docs/README.md`, `docs/superpowers/plans/README.md`; update `.pdca-status.json`**

- [ ] **Step 3: Verify CI file parses and status JSON is valid**

Run: `python3 -c "import json;json.load(open('docs/.pdca-status.json'))" && pnpm dlx yaml-lint .github/workflows/ci.yml || python3 -c "import yaml,sys;yaml.safe_load(open('.github/workflows/ci.yml'))"`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md apps/web/CLAUDE.md firmware/CLAUDE.md packages/CLAUDE.md .github tools docs
git commit -m "chore(repo): add CLAUDE.md hierarchy, CI, check script and PDCA status for team tracks"
```

---

### Task 9: Hardware docs — BOM, wiring, mechanics

**Files:**
- Create: `hardware/BOM.md`, `hardware/wiring.md`, `hardware/mechanics.md`

**Interfaces:**
- Consumes: plan §7 BOM table, design §6.1 pin map, §6.2 power, §6.3 mechanics.
- Produces: `BOM.md` — the plan §7 table with columns 부품 / 수량(+예비) / 용도 / 후보 모델 / 수량 확정 여부, ordered so that "order this week" items (ESP32 ×2, MG996R, MG90S, micro switches ×5, HC-SR501, reed set ×2, SSD1306, WS2812 ring 12, 5V 3A adapter + jack, 470 µF, breadboard/jumpers, desk lamp) come first; `wiring.md` — §6.1 pin table verbatim, §6.2 power notes, a text netlist (one line per connection), and the "GND common" warning in bold; `mechanics.md` — §6.3 steps, head-weight measurement procedure (measure head mass + arm length → torque = m·g·L, compare with MG90S 1.8 kg·cm / MG996R 9.4 kg·cm), item pad lever design.

- [ ] **Step 1: Write the three files**

- [ ] **Step 2: Verify every GPIO in `wiring.md` matches `firmware/CLAUDE.md` pin table**

Run: `grep -oE 'GPIO ?[0-9]+' hardware/wiring.md | sort -u; grep -oE 'GPIO ?[0-9]+' firmware/CLAUDE.md | sort -u`
Expected: identical sets.

- [ ] **Step 3: Commit**

```bash
git add hardware
git commit -m "docs(hardware): add BOM, wiring netlist and lamp retrofit notes"
```

---

## Follow-on plans (to be written when each track starts, week 2)

Each consumes the Interfaces produced above; none changes `@lamp/schema` without a vector regen.

| Plan | Scope | Key interfaces consumed | Owner track |
|------|-------|-------------------------|-------------|
| **Plan 2 — Web app** `2026-11-xx-lamp-web.md` | `/chat` with Claude tool use (`propose_lamp_plan`, schema = `lamp-plan-input.schema.json`, load `claude-api` skill), Edit/Accept; `/customize` (dnd-kit priority list, BehaviorPicker, TimingPanel, CalibrationPanel with live `setServo`); `/apply` with `DeviceTransport` + `WebSerialTransport` (boot wait, non-JSON ignore, 3 s timeout, `arm`) | `useLampStore`, `PlanRequestSchema/PlanResponseSchema`, `mergePlanIntoConfig`, §4.2 protocol | A |
| **Plan 3 — Simulation** `2026-11-xx-lamp-sim.md` | `/simulate`: R3F `LampModel` (base/arms/head primitives, pads with remaining items, door), `TimelinePlayer` driven by `buildTimeline(config, scenario)`, `ScenarioPicker` (SCENARIOS + custom), spotlight ∝ keyframe `led`, Re-simulate | `buildTimeline`, `Keyframe`, `SCENARIOS` | B |
| **Plan 4 — Firmware** `2026-11-xx-lamp-firmware.md` | `Sensors` (debounce 30 ms, PIR cooldown, mock mode), `StateMachine` (port of Task 3 rules), `MotionPlayer` (port of Task 4 with `MOTION_CONSTANTS`), `Actuators` (ESP32Servo ×2 with rest-on-attach, FastLED ring, SSD1306), full `SerialProtocol` (§4.2 incl. `mock`, `mode`, `arm`, `test`, `setServo`, `evt:state/keyframe`), NVS, `tools/hil-check.ts` comparing `evt:keyframe` to `vectors/*.json` within tolerance | `vectors/*.json`, `LampConfig.h`, `SerialProtocol` skeleton | C |

Integration milestone (plan §8, W3): Plan 2 `/apply` → Plan 4 device → `TWO_MISSING_REPEAT` reproduced on the real lamp; Plan 3 and real lamp recorded side by side.
