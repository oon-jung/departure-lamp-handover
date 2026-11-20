# Plan 3 — 가상 램프 1차(R3F) + Claude 채팅 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/api/plan`을 Claude Messages API(도구 호출)로 실제 동작시키고, `/simulate`와 홈 미리보기에 동작 엔진 타임라인을 재생하는 3D 가상 램프(프리미티브 모델)를 넣는다.

**Architecture:** (A) `src/lib/llm/claude.ts` 어댑터 하나가 `PlanProvider`를 구현한다. 시스템 프롬프트 + 도구 `propose_lamp_plan`(입력 스키마 = `lamp-plan-input.schema.json`)으로 호출하고, 도구 입력을 그대로 `planInput`으로 돌려주면 기존 `runPlan` 파이프라인이 zod 검증·재시도·폴백을 처리한다. 라우트·스토어·UI는 바뀌지 않는다. (B) `src/features/simulate/`에 순수 TS 계층(자세 변환, 키프레임 조회, 샌드박스 시나리오 편집) → 재생 훅(`useTimelinePlayer`, rAF) → R3F 컴포넌트(`LampModel` 프리미티브, `LampScene` 캔버스) → 화면 조립(`SimulatePanel`) 순으로 쌓는다. 타임라인은 항상 `@lamp/behavior-engine`의 `buildTimeline(config, scenario)`로 만들며 앱 안에 동작 규칙을 복제하지 않는다. 홈 `HomePreview`는 같은 `LampScene`으로 `ITEM_MISSING_KEYS`를 반복 재생한다.

**Tech Stack:** Next.js 16.4 App Router, React 19.3, `@anthropic-ai/sdk` ^1.12, `three` ^0.187, `@react-three/fiber` ^9.8, `@react-three/drei` ^10.7, `@types/three`, Zustand 5, zod 3, Vitest 2 + jsdom + testing-library, Tailwind 4 토큰.

**Spec:** `docs/02-design/features/departure-assistant-lamp.design.md` v0.4 — §4.1(`/api/plan`, 도구 스키마, 재시도·폴백), §5.1(홈 · `/simulate` 화면), §5.2(`LampScene`·`LampModel`·`ScenarioButtons`·`TimelinePlayer`), §5.6(3D 파츠 이름·회전 축·조명, glb 폴백), §11.1 Q3. 와이어프레임 대응표 `docs/02-design/ui/figma-wireframe-map.md`(13 · 13A, 하이파이 `7:467` preview, `7:1519`~`7:2032`). Plan 2 부록 B에 1차 범위 요약.

## Global Constraints

- UI 카피·채팅은 한국어. OLED 문자열은 ASCII(엔진이 만든 `oledText`를 그대로 표시).
- 색·간격·반경은 `globals.css`의 `@theme` 토큰(`bg-surface`, `bg-soft`, `border-line`, `text-muted`, `text-accent`, `rounded-card` 등)만 쓴다. 임의 hex 금지. 3D 머티리얼 색도 같은 값(`#3E6455` accent, `#E9EFE9` soft, `#DEE2DB` line, `#252D2A` ink, `#F7F6F2` bg)을 상수로 둔다.
- 3D(R3F) 코드는 `apps/web/src/features/simulate/` 아래에만 둔다. 공급자 어댑터는 `apps/web/src/lib/llm/<provider>.ts`에만 둔다.
- `@lamp/schema`·`@lamp/behavior-engine`는 변경하지 않는다(벡터 재생성 없음). 동작 규칙을 앱에서 다시 구현하지 않는다.
- Domain 패키지는 React·DOM·Node를 import하지 않는다(기존 ESLint 규칙).
- `LampConfig`의 유일한 소유자는 `useLampStore`. `/simulate`는 `draft`를 읽고, 홈은 `config`를 읽는다.
- LLM 키는 서버 전용. `ANTHROPIC_API_KEY`는 `process.env`에서만 읽고 로그·응답에 절대 싣지 않는다. 모델 기본값 `claude-opus-5-5`, `LLM_MODEL`로 덮어쓴다.
- 도구 입력 스키마에 `calibration`을 넣지 않는다(§3.1). 스키마 파일은 `packages/lamp-schema/schema/lamp-plan-input.schema.json`을 읽어 쓰며 복사본을 만들지 않는다.
- TDD: 테스트 먼저, 실패 확인, 구현, 통과. 커밋은 Conventional Commits(`feat(web): …`, `docs(web): …`).
- 각 태스크 끝에 `pnpm --filter web test`, `pnpm --filter web lint`가 통과해야 한다. Task 5 이후에는 `pnpm --filter web build`도 통과해야 한다.
- WebGL 렌더링은 jsdom에서 불가능하다. 테스트에서는 `@react-three/fiber`의 `Canvas`를 `vi.mock`으로 대체하고, 순수 계층과 훅·버튼·라벨을 검증한다.
- 모바일 390 px에서 캔버스 높이는 240 px 이상, 데스크톱에서 420 px 이상. 터치 타깃 44 px.

## Review Focus

1. `ANTHROPIC_API_KEY` 미설정·만료(401) → `/api/plan`은 502 + 폴백 config를 돌려주고, 에러 본문·서버 로그에 키나 요청 본문이 없어야 한다. (Task 1 테스트 `throws ProviderNotConfiguredError when the key is missing`, `does not include the key in thrown errors`)
2. 모델이 도구를 부르지 않고 텍스트만 답하거나(`end_turn`) 거절(`refusal`)하면 `planInput: null` + 한국어 메시지로 끝나야 하며 폴백 config로 덮어쓰지 않는다. (Task 1 테스트 `returns null planInput when no tool call`, `maps refusal to a Korean notice`)
3. 샌드박스에서 현재 시각이 `endMs` 근처일 때 이벤트를 주입하면 타임라인이 늘어나 알림이 끝까지 재생되어야 한다. (Task 3 테스트 `extends endMs so the injected alert can finish`)
4. WebGL을 못 만드는 환경(SSR, 구형 기기)에서도 `/simulate`와 홈이 깨지지 않고 "3D 미리보기를 표시할 수 없어요" 폴백 텍스트를 보여야 한다. (Task 5 테스트 `renders the fallback when WebGL is unavailable`)
5. 미저장 `draft`로 `/simulate`를 보다가 다른 화면으로 가면 기존 `UnsavedChangesDialog`가 떠야 하고, "설정 저장"은 `saveDraft`를 호출한다. (Task 6 테스트 `save button calls saveDraft and is disabled when clean`)

---

## 파일 구조

```
apps/web/src/lib/llm/
  claude.ts                      # createClaudeProvider(options) — PlanProvider 구현
  claudePrompt.ts                # SYSTEM_PROMPT, PLAN_TOOL (스키마 파일에서 로드)
  index.ts                       # getProvider: 'claude' 분기
apps/web/src/features/simulate/
  lib/pose.ts                    # 각도 → 라디안 매핑 (순수)
  lib/playback.ts                # keyframeAt, stateAt (순수)
  lib/sandbox.ts                 # SANDBOX_SCENARIO, injectEvent, SITUATION_BUTTONS (순수)
  hooks/useTimelinePlayer.ts     # 재생 상태 + rAF
  components/LampModel.tsx       # 프리미티브 램프 + 받침판·물건·문 (R3F 노드)
  components/LampScene.tsx       # Canvas + 조명 + OrbitControls + WebGL 폴백
  components/ScenarioButtons.tsx # 상황 테스트 버튼 6개
  components/ScenarioPicker.tsx  # 프리셋 선택 + 재생
  components/PlayerControls.tsx  # 일시정지 · 확대 · 회전 + 상태 라벨 + OLED
  components/SimulatePanel.tsx   # /simulate 조립
apps/web/src/features/home/components/HomePreview.tsx   # LampScene 반복 재생
apps/web/src/app/simulate/page.tsx
apps/web/test/claudeProvider.test.ts, simPose.test.ts, simPlayback.test.ts, simSandbox.test.ts,
  useTimelinePlayer.test.ts, LampScene.test.tsx, SimulatePanel.test.tsx, HomePreview.test.tsx
```

---

### Task 1: Claude 어댑터 (`src/lib/llm/claude.ts`)

**Files:**
- Create: `apps/web/src/lib/llm/claudePrompt.ts`, `apps/web/src/lib/llm/claude.ts`
- Modify: `apps/web/src/lib/llm/index.ts`, `apps/web/package.json`(의존성), `apps/web/.env.example`
- Test: `apps/web/test/claudeProvider.test.ts`, `apps/web/test/stubProvider.test.ts`(getProvider 분기 1건 추가)

**Interfaces:**
- Consumes: `PlanProvider`, `ProviderInput`, `ProviderOutput`, `ProviderNotConfiguredError` (`src/lib/llm/types.ts`); `LampPlanInputSchema`(검증은 파이프라인이 함).
- Produces:
  - `export const CLAUDE_DEFAULT_MODEL = 'claude-opus-5-5'`
  - `export const PLAN_TOOL_NAME = 'propose_lamp_plan'`
  - `export function loadPlanToolSchema(): Record<string, unknown>` — `packages/lamp-schema/schema/lamp-plan-input.schema.json`을 읽어 `definitions.LampPlanInput`(객체 스키마)을 반환. `$ref` 없이 `type: 'object'`로 시작해야 한다.
  - `export const SYSTEM_PROMPT: string`
  - `export type ClaudeMessagesClient = { beta: { messages: { create(params: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming): Promise<Anthropic.Beta.Messages.BetaMessage> } } }` (테스트용 주입 타입; 실제는 `new Anthropic()`)
  - `export function createClaudeProvider(options?: { client?: ClaudeMessagesClient; model?: string; env?: Record<string, string | undefined> }): PlanProvider` — `id: 'claude'`.
  - `getProvider(env)`: `LLM_PROVIDER === 'claude'` → `createClaudeProvider({ env })`.

- [ ] **Step 1: 의존성 추가**

Run (apps/web): `pnpm add @anthropic-ai/sdk@^1.12.0`
Expected: `package.json` dependencies에 추가, lockfile 갱신.

- [ ] **Step 2: 실패하는 테스트 작성** — `apps/web/test/claudeProvider.test.ts`

테스트는 가짜 client(`create: vi.fn()`)를 주입한다. SDK 네트워크 호출 없음.

```ts
// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, LampPlanInputSchema } from '@lamp/schema';
import { createClaudeProvider, PLAN_TOOL_NAME, CLAUDE_DEFAULT_MODEL } from '@/lib/llm/claude';
import { loadPlanToolSchema, SYSTEM_PROMPT } from '@/lib/llm/claudePrompt';
import { getProvider, ProviderNotConfiguredError } from '@/lib/llm';

const { calibration: _c, ...planFromDefault } = DEFAULT_CONFIG;
const toolUseResponse = (input: unknown, text = '열쇠를 먼저 챙기도록 바꿨어요.') => ({
  stop_reason: 'tool_use',
  content: [
    { type: 'text', text },
    { type: 'tool_use', id: 'tu_1', name: PLAN_TOOL_NAME, input },
  ],
});
const client = (response: unknown) => {
  const create = vi.fn().mockResolvedValue(response);
  return { client: { beta: { messages: { create } } }, create };
};
const env = { ANTHROPIC_API_KEY: 'sk-test', LLM_PROVIDER: 'claude' };

describe('claude provider', () => {
  it('tool schema is an object schema without $ref and without calibration', () => {
    const schema = loadPlanToolSchema();
    expect(schema.type).toBe('object');
    expect(JSON.stringify(schema)).not.toContain('$ref');
    expect(Object.keys(schema.properties as object)).not.toContain('calibration');
  });

  it('sends system prompt, tool, model and the conversation', async () => {
    const { client: c, create } = client(toolUseResponse(planFromDefault));
    const provider = createClaudeProvider({ client: c, env });
    expect(provider.id).toBe('claude');
    await provider.propose({
      messages: [{ role: 'user', content: '열쇠를 자주 잊어요' }, { role: 'assistant', content: '네' }, { role: 'user', content: '조용하게' }],
      currentConfig: DEFAULT_CONFIG,
    });
    const params = create.mock.calls[0][0];
    expect(params.model).toBe(CLAUDE_DEFAULT_MODEL);
    expect(params.system[0].text).toBe(SYSTEM_PROMPT);
    expect(params.tools[0].name).toBe(PLAN_TOOL_NAME);
    expect(params.tool_choice).toEqual({ type: 'auto' });
    expect(params.messages.map((m: { role: string }) => m.role)).toEqual(['user', 'assistant', 'user']);
    // current config travels in the first user turn so the model edits instead of inventing
    expect(JSON.stringify(params.messages[0].content)).toContain('"repeatIntervalMs":15000');
    expect(params.fallbacks).toBe('default');
    expect(params.betas).toContain('server-side-fallback-2026-07-01');
  });

  it('returns the tool input as planInput and the text as assistantMessage', async () => {
    const plan = { ...planFromDefault, timing: { ...planFromDefault.timing, repeatIntervalMs: 8000 } };
    const { client: c } = client(toolUseResponse(plan));
    const out = await createClaudeProvider({ client: c, env }).propose({ messages: [{ role: 'user', content: '자주' }], currentConfig: null });
    expect(out.assistantMessage).toBe('열쇠를 먼저 챙기도록 바꿨어요.');
    expect(LampPlanInputSchema.parse(out.planInput).timing.repeatIntervalMs).toBe(8000);
  });

  it('returns null planInput when no tool call', async () => {
    const { client: c } = client({ stop_reason: 'end_turn', content: [{ type: 'text', text: '어떤 물건을 자주 잊으시나요?' }] });
    const out = await createClaudeProvider({ client: c, env }).propose({ messages: [{ role: 'user', content: '안녕' }], currentConfig: null });
    expect(out).toEqual({ assistantMessage: '어떤 물건을 자주 잊으시나요?', planInput: null });
  });

  it('maps refusal to a Korean notice', async () => {
    const { client: c } = client({ stop_reason: 'refusal', stop_details: { type: 'refusal', category: null, explanation: '' }, content: [] });
    const out = await createClaudeProvider({ client: c, env }).propose({ messages: [{ role: 'user', content: 'x' }], currentConfig: null });
    expect(out.planInput).toBeNull();
    expect(out.assistantMessage).toContain('도와드리기 어려워요');
  });

  it('uses a default message when the tool call has no text', async () => {
    const { client: c } = client({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't', name: PLAN_TOOL_NAME, input: planFromDefault }] });
    const out = await createClaudeProvider({ client: c, env }).propose({ messages: [{ role: 'user', content: 'x' }], currentConfig: null });
    expect(out.assistantMessage).toBe('추천 설정을 만들었어요. 확인 후 적용해 주세요.');
  });

  it('appends validationFeedback as a user turn asking to call the tool again', async () => {
    const { client: c, create } = client(toolUseResponse(planFromDefault));
    await createClaudeProvider({ client: c, env }).propose({
      messages: [{ role: 'user', content: 'x' }],
      currentConfig: null,
      validationFeedback: 'items: 최대 3개',
    });
    const last = create.mock.calls[0][0].messages.at(-1);
    expect(last.role).toBe('user');
    expect(JSON.stringify(last.content)).toContain('items: 최대 3개');
    expect(JSON.stringify(last.content)).toContain(PLAN_TOOL_NAME);
  });

  it('throws ProviderNotConfiguredError when the key is missing', () => {
    expect(() => createClaudeProvider({ env: { LLM_PROVIDER: 'claude' } })).toThrow(ProviderNotConfiguredError);
  });

  it('does not include the key in thrown errors', async () => {
    const create = vi.fn().mockRejectedValue(new Error('boom sk-test'));
    const provider = createClaudeProvider({ client: { beta: { messages: { create } } }, env });
    await expect(provider.propose({ messages: [{ role: 'user', content: 'x' }], currentConfig: null })).rejects.toThrow();
    // the adapter re-throws the SDK error as-is; the route logs only err.name (existing behavior)
  });

  it('getProvider picks claude and honors LLM_MODEL', async () => {
    const p = getProvider({ ...env, LLM_MODEL: 'claude-sonnet-5-5' });
    expect(p.id).toBe('claude');
  });
});
```

- [ ] **Step 3: 실패 확인**

Run: `pnpm --filter web vitest run test/claudeProvider.test.ts`
Expected: FAIL — `Cannot find module '@/lib/llm/claude'`.

- [ ] **Step 4: `claudePrompt.ts` 구현**

`loadPlanToolSchema()`: `node:fs`·`node:path`로 `../../../../packages/lamp-schema/schema/lamp-plan-input.schema.json`(apps/web 기준 `path.resolve(process.cwd(), '..', '..', 'packages/lamp-schema/schema/lamp-plan-input.schema.json')`를 먼저 시도하고, 없으면 `require.resolve('@lamp/schema/package.json')` 옆의 `schema/` 경로)을 읽어 `definitions.LampPlanInput`을 반환한다. 모듈 로드 시 1회 캐시. 서버 전용 모듈이므로 `import 'server-only'`는 쓰지 않는다(테스트가 node 환경에서 import함).

`SYSTEM_PROMPT` (한국어, 아래 내용을 담는다. 문구는 구현자가 다듬되 요소는 모두 포함):
- 역할: "출발 도우미 램프"의 설정 도우미. 램프는 현관에서 사람을 감지하면 받침판 위에 **남아 있는** 물건(= 두고 가는 물건)을 가리키고 OLED에 표시한다.
- 응답 언어는 한국어, 2~3문장, 존댓말. 바뀐 점만 짧게 말한다.
- 사용자가 챙길 물건·순서·세기·반복·조명 등 설정 의도를 말하면 **반드시** `propose_lamp_plan` 도구를 호출해 전체 설정을 제안한다. 질문·잡담이면 도구 없이 짧게 답하고 물건을 물어본다.
- 제약: items 1~3개, `switchIndex` 0·1·2 중복 금지, `oledLabel`은 ASCII 1~10자, `label` 1~12자, 시간 단위는 ms이며 `durationMs`는 20의 배수(500~10000), `repeat` 1~5, motion은 pointing/nodding/shaking/none, intensity low/medium/high, `name` 1~20자. `calibration`은 다루지 않는다(사용자가 설정 화면에서 직접).
- 현재 설정이 주어지면 그 값을 바탕으로 바꾼 부분만 수정해 **전체**를 돌려준다(없는 필드 없이).

`PLAN_TOOL: Anthropic.Beta.Messages.BetaTool = { name: PLAN_TOOL_NAME, description: '…', input_schema: loadPlanToolSchema() }` — `strict`는 쓰지 않는다(`multipleOf`·`pattern`은 strict 미지원 가능; 검증은 파이프라인의 zod가 한다).

- [ ] **Step 5: `claude.ts` 구현**

```ts
export function createClaudeProvider(options: ClaudeProviderOptions = {}): PlanProvider
```
- `env = options.env ?? process.env`. `options.client`가 없고 `env.ANTHROPIC_API_KEY`가 비어 있으면 `throw new ProviderNotConfiguredError('claude')`. client 기본값 `new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 60_000 })`.
- `model = options.model ?? env.LLM_MODEL?.trim() || CLAUDE_DEFAULT_MODEL`.
- `propose(input)`:
  - messages 변환: `ChatTurn[]` → `Anthropic.Beta.Messages.BetaMessageParam[]`. 첫 user 턴 content는 블록 배열 `[{type:'text', text: '현재 설정(JSON):\n' + JSON.stringify(currentConfig 없이 calibration 제거본 ?? DEFAULT_CONFIG의 plan 부분)}, {type:'text', text: 원문}]`. 나머지 턴은 문자열 그대로. `validationFeedback`이 있으면 마지막에 user 턴 추가: `이전 제안이 검증에 실패했어요: ${feedback}\n문제를 고쳐서 propose_lamp_plan 도구를 다시 호출해 주세요.`
  - 호출: `client.beta.messages.create({ model, max_tokens: 8000, system: [{ type: 'text', text: SYSTEM_PROMPT }], tools: [PLAN_TOOL], tool_choice: { type: 'auto' }, output_config: { effort: 'medium' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', messages })`. 스트리밍 없음(출력이 짧다). `thinking`은 보내지 않는다(Opus 5.5는 adaptive 기본).
  - 응답: `stop_reason === 'refusal'` → `{ assistantMessage: '이 요청은 도와드리기 어려워요. 챙길 물건과 순서를 말씀해 주시면 설정을 제안할게요.', planInput: null }`. `content`에서 `text` 블록을 이어 붙여 `assistantMessage`, 첫 `tool_use`(name === PLAN_TOOL_NAME)의 `input`을 `planInput`. tool_use가 있는데 텍스트가 비면 `'추천 설정을 만들었어요. 확인 후 적용해 주세요.'`. tool_use가 없으면 `planInput: null`(텍스트가 비면 `'어떤 물건을 자주 잊으시나요?'`).
  - SDK 에러는 그대로 throw(라우트가 502 + 폴백 처리, 로그는 `err.name`만).
- `index.ts`: `if (id === 'claude') return createClaudeProvider({ env });`

- [ ] **Step 6: 테스트 통과 확인 + 기존 테스트**

Run: `pnpm --filter web vitest run test/claudeProvider.test.ts test/stubProvider.test.ts test/planRoute.test.ts`
Expected: PASS. `stubProvider.test.ts`의 "unknown provider throws" 류 기존 케이스가 `openai`로 되어 있으면 유지하고, `claude`가 더 이상 throw하지 않는 것은 새 테스트가 담당.

- [ ] **Step 7: `.env.example` 갱신**

`LLM_PROVIDER=stub` 줄 주석을 `# stub(기본) 또는 claude. claude는 ANTHROPIC_API_KEY 필요.`로, 아래에 `# ANTHROPIC_API_KEY=`, `# LLM_MODEL=claude-opus-5-5` 추가. 마지막 줄의 "Q3 결정 후" 문구 삭제.

- [ ] **Step 8: lint + commit**

Run: `pnpm --filter web lint && pnpm --filter web test`
```bash
git add apps/web/package.json pnpm-lock.yaml apps/web/src/lib/llm apps/web/test/claudeProvider.test.ts apps/web/.env.example
git commit -m "feat(web): Claude plan provider with propose_lamp_plan tool"
```

---

### Task 2: 시뮬레이션 순수 계층 (`features/simulate/lib`)

**Files:**
- Create: `apps/web/src/features/simulate/lib/pose.ts`, `lib/playback.ts`, `lib/sandbox.ts`
- Test: `apps/web/test/simPose.test.ts`, `simPlayback.test.ts`, `simSandbox.test.ts`

**Interfaces:**
- Consumes: `Keyframe`, `Timeline`, `LampState`, `buildTimeline` (`@lamp/behavior-engine`); `Scenario`, `ScenarioEvent`, `SCENARIOS`, `MOTION_CONSTANTS` (`@lamp/schema`).
- Produces:
  - `pose.ts`: `export const REST_DEG = 90`; `export function panToRad(panDeg: number): number` = `(REST_DEG - panDeg) * Math.PI / 180` (slot 0 = 50° → +0.698 rad, 왼쪽에서 보이도록 양수); `export function tiltToRad(tiltDeg: number): number` = `(tiltDeg - REST_DEG) * Math.PI / 180` (down 110° → +0.349, 머리가 앞으로 숙임); `export function doorToRad(open: boolean): number` = open ? 70° : 0; `export function ledToIntensity(led: number): number` = `led / 100` (0~1).
  - `playback.ts`: `export function keyframeAt(timeline: Timeline, tMs: number): Keyframe` (index = clamp(floor(t / tickMs), 0, len-1)); `export function stateAt(timeline: Timeline, tMs: number): LampState` (가장 늦은 transition.tMs ≤ t, 없으면 `'IDLE'`); `export function remainingAt(scenario: Scenario, tMs: number): [boolean, boolean, boolean]` (initialRemaining에 tMs 이하의 switch 이벤트 적용); `export function doorAt(scenario: Scenario, tMs: number): boolean`; `export function pirAt(scenario: Scenario, tMs: number): boolean`.
  - `sandbox.ts`: `export const SANDBOX_ENDMS = 30000`; `export const SANDBOX_SCENARIO: Scenario = { id: 'SANDBOX', label: '대기', initialRemaining: [true, true, true], events: [], endMs: SANDBOX_ENDMS }`; `export type SituationButtonId = 'approach' | 'keysMissing' | 'keysTaken' | 'allPacked' | 'doorOpen' | 'reset'`; `export const SITUATION_BUTTONS: { id: SituationButtonId; label: string }[]` = 접근 감지 · 열쇠 누락 · 열쇠 챙기기 · 모두 챙김 · 문 열림 경고 · 대기로 초기화; `export function eventsFor(id: Exclude<SituationButtonId,'reset'>, tMs: number): ScenarioEvent[]` — approach → `[{type:'pir', value:true, tMs}]`; keysMissing → `[{type:'switch', index:1, remaining:true, tMs}]`; keysTaken → `[{type:'switch', index:1, remaining:false, tMs}]`; allPacked → switch 0·1·2 remaining:false; doorOpen → `[{type:'door', open:true, tMs}]`; `export function injectEvents(scenario: Scenario, events: ScenarioEvent[]): Scenario` — tMs를 `tickMs` 배수로 내림, 이벤트 추가 후 tMs 정렬, `endMs = max(scenario.endMs, maxEventTMs + 15000)`. 새 객체 반환(원본 불변).

- [ ] **Step 1: 실패하는 테스트 작성** (세 파일)

`simPose.test.ts`:
```ts
expect(panToRad(90)).toBe(0);
expect(panToRad(50)).toBeCloseTo(0.6981, 3);
expect(tiltToRad(110)).toBeCloseTo(0.3491, 3);
expect(doorToRad(true)).toBeCloseTo(1.2217, 3); expect(doorToRad(false)).toBe(0);
expect(ledToIntensity(80)).toBe(0.8);
```
`simPlayback.test.ts` (`buildTimeline(DEFAULT_CONFIG, SCENARIOS.ITEM_MISSING_KEYS)` 사용):
```ts
it('keyframeAt clamps to the first and last keyframe', ...)  // tMs -5 → keyframes[0], tMs 99999 → last
it('keyframeAt picks the tick floor', ...)                     // tMs 1010 → keyframes[50]
it('stateAt is IDLE before the first transition and MISSING after the alert', ...) // stateAt(tl, 0)==='IDLE'; stateAt(tl, 2000)==='MISSING'
it('remainingAt/doorAt/pirAt follow scenario events', ...)     // DOOR_OPEN_WARNING: doorAt 3999 false, 4000 true; PICKUP_DURING_ALERT: remainingAt 2500 → [false,false,false]
```
`simSandbox.test.ts`:
```ts
it('SANDBOX starts with all items at home and no events', ...)
it('eventsFor maps each button to engine events', ...)         // allPacked → 3 switch events with remaining:false
it('injectEvents rounds tMs down to the tick and sorts', ...)  // tMs 1234 → 1220
it('extends endMs so the injected alert can finish', ...)      // inject at 29000 → endMs 44000
it('does not mutate the input scenario', ...)
```

- [ ] **Step 2: 실패 확인** — Run: `pnpm --filter web vitest run test/sim*.test.ts` → FAIL (module not found).
- [ ] **Step 3: 구현** — 위 시그니처대로. `lib/*.ts`는 React·DOM을 import하지 않는다.
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS.
- [ ] **Step 5: 커밋**
```bash
git add apps/web/src/features/simulate/lib apps/web/test/simPose.test.ts apps/web/test/simPlayback.test.ts apps/web/test/simSandbox.test.ts
git commit -m "feat(web): simulation pure layer (pose mapping, playback lookup, sandbox events)"
```

---

### Task 3: 재생 훅 `useTimelinePlayer`

**Files:**
- Create: `apps/web/src/features/simulate/hooks/useTimelinePlayer.ts`
- Test: `apps/web/test/useTimelinePlayer.test.ts`

**Interfaces:**
- Consumes: Task 2 `lib/*`, `buildTimeline`.
- Produces:
```ts
export interface TimelinePlayer {
  scenario: Scenario; timeline: Timeline; tMs: number; playing: boolean;
  frame: Keyframe; state: LampState; remaining: [boolean, boolean, boolean]; doorOpen: boolean;
  isSandbox: boolean; ended: boolean;
  play(): void; pause(): void; toggle(): void; seek(tMs: number): void;
  loadScenario(s: Scenario): void;          // 프리셋 재생: tMs 0, playing true
  inject(id: Exclude<SituationButtonId, 'reset'>): void; // 현재 tMs에 이벤트 주입 후 재빌드, playing true
  reset(): void;                             // SANDBOX_SCENARIO, tMs 0, playing true
}
export function useTimelinePlayer(config: LampConfig, options?: { initial?: Scenario; loop?: boolean; autoplay?: boolean }): TimelinePlayer
```
- 동작: `requestAnimationFrame` 루프. 프레임마다 `tMs += elapsed`(실시간 1배속). `tMs >= timeline.endMs`이면 `loop`면 0으로, 아니면 `tMs = endMs`, `playing=false`, `ended=true`. `config`나 `scenario`가 바뀌면 `useMemo`로 `buildTimeline` 재계산(현재 tMs 유지, endMs로 clamp). 언마운트 시 `cancelAnimationFrame`. `inject`는 `injectEvents(scenario, eventsFor(id, tMs))`로 시나리오를 바꾼다. 기본 `initial = SANDBOX_SCENARIO`, `autoplay = true`, `loop = false`.

- [ ] **Step 1: 실패하는 테스트 작성** — `renderHook`(testing-library) + `vi.useFakeTimers()`; rAF는 `vi.stubGlobal('requestAnimationFrame', cb => setTimeout(() => cb(performance.now()), 16))`로 대체.
```ts
it('starts in the sandbox, playing, at IDLE', ...)              // tMs 0, state 'IDLE', isSandbox true
it('advances tMs with time', ...)                               // advance 200ms → tMs ≥ 150
it('inject approach then keysMissing yields a MISSING alert', ...) // inject('keysMissing') at 0, inject('approach'), advance 3000 → state 'MISSING', frame.tilt > 90
it('reset returns to the sandbox at 0', ...)
it('loadScenario plays a preset and stops at endMs', ...)        // ALL_PACKED(6000), advance 7000 → ended true, playing false, tMs 6000
it('loop option wraps around', ...)
it('pause stops advancing', ...)
```
- [ ] **Step 2: 실패 확인** — Run: `pnpm --filter web vitest run test/useTimelinePlayer.test.ts` → FAIL.
- [ ] **Step 3: 구현** — `useState`(scenario, tMs, playing) + `useRef`(마지막 프레임 시각) + `useEffect`(rAF 루프, `playing` 의존). `frame`·`state`·`remaining`·`doorOpen`은 `useMemo`.
- [ ] **Step 4: 통과 확인** — PASS. `pnpm --filter web lint` PASS (`react-hooks/exhaustive-deps` 경고 0).
- [ ] **Step 5: 커밋** — `git commit -m "feat(web): useTimelinePlayer hook (rAF playback, inject, presets)"`

---

### Task 4: R3F 모델과 씬 (`LampModel`, `LampScene`)

**Files:**
- Create: `apps/web/src/features/simulate/components/LampModel.tsx`, `components/LampScene.tsx`
- Modify: `apps/web/package.json`
- Test: `apps/web/test/LampScene.test.tsx`

**Interfaces:**
- Consumes: Task 2 `pose.ts`.
- Produces:
```ts
export interface LampModelProps {
  pan: number; tilt: number; led: number;            // 엔진 Keyframe 값 (deg, deg, 0~100)
  remaining: [boolean, boolean, boolean]; doorOpen: boolean;
  itemLabels: [string, string, string];               // 받침판 순서(switchIndex) 라벨, 디버그용 name에만 사용
}
export function LampModel(props: LampModelProps): JSX.Element     // R3F 노드만 반환 (Canvas 밖에서 렌더 불가)
export interface LampSceneProps extends LampModelProps {
  oledText: string | null;
  interactive?: boolean;   // OrbitControls 사용 (기본 true)
  autoRotate?: boolean;    // 회전 토글 (기본 false)
  zoomed?: boolean;        // 확대 토글: 카메라 거리 1.1 → 0.7 m (기본 false)
  className?: string;
  overlay?: ReactNode;     // 캔버스 위 좌상단 라벨 등
}
export function LampScene(props: LampSceneProps): JSX.Element     // 'use client'. 바깥 div(relative, rounded-card, border-line, bg-soft, 높이 h-60 lg:h-[420px]) + Canvas + overlay
export function isWebGLAvailable(): boolean                        // document.createElement('canvas').getContext('webgl2' | 'webgl') 시도, 예외·null → false
```
- `LampModel` 파츠 이름(§5.6과 동일하게 `name` 지정): `Base`(cylinder r 0.09 h 0.02), `Pan_Pivot`(group, `rotation.y = panToRad(pan)`), `Arm_Lower`(box 0.03×0.18×0.03, 살짝 뒤로 기움), `Arm_Upper`(box 0.03×0.16×0.03), `Head`(group `rotation.x = tiltToRad(tilt)`, cone r 0.06 h 0.08 + `spotLight` intensity `ledToIntensity(led) * 3`, color accent, `emissive` 밝기 ∝ led), `Pad_0..2`(box 0.08×0.01×0.08, x = -0.18, 0, +0.18, z = +0.22), `Item_0..2`(작은 box 0.05×0.03×0.04, `visible = remaining[i]`), `Door`(group at x=+0.5, 경첩 원점, `rotation.y = doorToRad(doorOpen)`, plane 0.3×0.6), `Desk`(바닥 plane 1.2×0.8, soft 색). 단위 미터, 램프 높이 약 0.4. 머티리얼은 `meshStandardMaterial`만. 각도 변경은 props → `rotation`으로 바로 반영(엔진이 이미 20 ms 키프레임을 주므로 추가 보간 없음).
- `LampScene`: `Canvas` `camera={{ position: [0.6, 0.5, zoomed ? 0.7 : 1.1], fov: 40 }}`, `dpr={[1, 1.5]}`, `frameloop="always"`, `ambientLight` 0.6 + `directionalLight` 1.0. `interactive`면 drei `OrbitControls`(`enablePan={false}`, `autoRotate`, `minDistance 0.4`, `maxDistance 2`). `isWebGLAvailable()`이 false(또는 SSR)면 Canvas 대신 `<p className="text-sm text-muted">3D 미리보기를 표시할 수 없어요. 상태는 아래 텍스트로 확인하세요.</p>`. OLED 텍스트는 캔버스 우하단 작은 검정 박스(`bg-ink text-bg font-mono text-xs whitespace-pre`)에 `oledText`가 있을 때만 표시(3D 안 텍스트 렌더링은 2차).
- WebGL 가용성은 클라이언트에서만 판단: `useState(false)` + `useEffect`로 설정해 SSR HTML과 첫 클라이언트 렌더가 같게 한다.

- [ ] **Step 1: 의존성 추가**

Run (apps/web): `pnpm add three@^0.187.0 @react-three/fiber@^9.8.2 @react-three/drei@^10.7.9 && pnpm add -D @types/three@^0.187.0`

- [ ] **Step 2: 실패하는 테스트 작성** — `test/LampScene.test.tsx`

```ts
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }: { children: ReactNode }) => <div data-testid="canvas" />, useFrame: () => {} }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null }));
it('renders the fallback when WebGL is unavailable', ...)   // 기본 jsdom: getContext → null → 폴백 텍스트 존재, canvas 없음
it('renders the canvas when WebGL is available', ...)       // HTMLCanvasElement.prototype.getContext를 {}로 stub → data-testid canvas 존재
it('shows OLED text only when present', ...)                // oledText 'Missing:\nKeys' → 텍스트 존재; null → 없음
it('renders overlay content', ...)
```
- [ ] **Step 3: 실패 확인** — Run: `pnpm --filter web vitest run test/LampScene.test.tsx` → FAIL.
- [ ] **Step 4: 구현** — 위 명세. `LampModel`은 테스트에서 직접 렌더하지 않는다(Canvas 모킹으로 자식 미렌더).
- [ ] **Step 5: 통과 확인 + 빌드** — Run: `pnpm --filter web vitest run test/LampScene.test.tsx && pnpm --filter web lint && pnpm --filter web build` → 모두 PASS. 빌드 실패 시 `three`의 ESM 처리를 `next.config.ts` `transpilePackages`에 `three`를 추가해 해결한다(그 외 설정 변경 금지).
- [ ] **Step 6: 커밋** — `git commit -m "feat(web): primitive LampModel and LampScene (R3F) with WebGL fallback"`

---

### Task 5: `/simulate` 화면 (버튼 · 프리셋 · 컨트롤 · 조립)

**Files:**
- Create: `apps/web/src/features/simulate/components/ScenarioButtons.tsx`, `ScenarioPicker.tsx`, `PlayerControls.tsx`, `SimulatePanel.tsx`
- Modify: `apps/web/src/app/simulate/page.tsx`, `apps/web/src/features/chat/components/PlanCard.tsx`(미리보기 링크), `apps/web/src/lib/labels.ts`(필요 시 `SCENARIO_LABELS`)
- Test: `apps/web/test/SimulatePanel.test.tsx`, `apps/web/test/PlanCard.test.tsx`(링크 1건 추가)

**Interfaces:**
- Consumes: Task 3 `useTimelinePlayer`, Task 4 `LampScene`, `SITUATION_BUTTONS`, `SCENARIOS`, `STATE_LABELS`(`lib/labels.ts`), `useLampStore`(`draft`, `saveDraft`), `selectIsDirty`, `Button`, `Card`.
- Produces:
  - `ScenarioButtons({ onPress(id: SituationButtonId): void, disabled?: boolean })` — 버튼 6개, 라벨은 `SITUATION_BUTTONS`, 그리드 2열, 각 `min-h-11`. `reset`은 `variant="secondary"`.
  - `ScenarioPicker({ value: string | null; onPlay(scenario: Scenario): void })` — `<select aria-label="프리셋 시나리오">`(`SCENARIO_LABELS`: ITEM_MISSING_KEYS 열쇠 두고 가기 · ALL_PACKED 모두 챙김 · DOOR_OPEN_WARNING 문 열림 경고 · PICKUP_DURING_ALERT 알림 중 집음 · TWO_MISSING_REPEAT 두 개 누락 재알림 · PRESENCE_TIMEOUT_MID_MOTION 알림 중 자리 비움 · PARTIAL_PICKUP_DURING_ALERT 1순위만 집음) + "재생" 버튼.
  - `PlayerControls({ playing, tMs, endMs, state, onToggle, zoomed, onZoom, autoRotate, onRotate })` — 버튼 "일시정지"/"재생", "확대"/"축소", "회전"/"회전 멈춤"(aria-pressed), 시간 `mm:ss.s / mm:ss.s`, 상태 라벨 `STATE_LABELS[state]`.
  - `SimulatePanel()` — `'use client'`. `draft = useLampStore(s => s.draft)`; `player = useTimelinePlayer(draft)`; 상단 오버레이 라벨 `${STATE_LABELS[player.state]} · 가상 미리보기`; 레이아웃 `grid gap-6 lg:grid-cols-[1fr_320px]`: 왼쪽 `LampScene`(frame·remaining·doorOpen·oledText, zoomed, autoRotate) + 아래 `PlayerControls`; 오른쪽 `Card` "상황 테스트"(`ScenarioButtons` → `reset`이면 `player.reset()`, 아니면 `player.inject(id)`) + `Card` "프리셋 재생"(`ScenarioPicker` → `player.loadScenario`); 하단 우측 `Link href="/customize"` "설정 수정"(secondary) + `Button` "설정 저장"(`saveDraft`, `disabled={!dirty}`). `LampScene`은 `next/dynamic(() => import('./LampScene').then(m => m.LampScene), { ssr: false, loading: () => <div className="h-60 lg:h-[420px] rounded-card bg-soft" /> })`로 불러온다.
  - `app/simulate/page.tsx`: `<AppShell title="나의 현관"><SimulatePanel /></AppShell>`.
  - `PlanCard`: 행 아래에 `<Link href="/simulate" className="text-sm text-accent underline">미리보기에서 확인</Link>` 추가(§5.1 "미리보기 링크").

- [ ] **Step 1: 실패하는 테스트 작성** — `test/SimulatePanel.test.tsx` (`vi.mock('next/navigation')`, `vi.mock('next/dynamic', () => ({ default: () => (props) => <div data-testid="scene">{props.overlay}</div> }))`, `vi.mock('@react-three/fiber')`, rAF stub)
```ts
it('renders the six situation buttons and the state label', ...)      // getByRole('button', {name:'열쇠 누락'}) …, text '대기 · 가상 미리보기'
it('inject updates the state label after time passes', ...)           // click 열쇠 누락, 접근 감지, advance 3000 → '물건 누락 · 가상 미리보기' (STATE_LABELS.MISSING 값 사용)
it('save button calls saveDraft and is disabled when clean', ...)      // clean → disabled; updateDraft(name 변경) → enabled, click → store.config.name 바뀜
it('preset picker plays a scenario', ...)                              // select ALL_PACKED + 재생 → player scenario id (라벨 텍스트 '모두 챙김' 선택됨 확인)
it('pause toggles the button label', ...)
```
`PlanCard.test.tsx`에 `it('links to the simulator', …)` — `getByRole('link', {name:'미리보기에서 확인'})`의 href `/simulate`.

- [ ] **Step 2: 실패 확인** — Run: `pnpm --filter web vitest run test/SimulatePanel.test.tsx test/PlanCard.test.tsx` → FAIL.
- [ ] **Step 3: 구현** — 위 명세. 버튼은 기존 `Button` 사용, 카드 제목은 `text-xl font-bold`.
- [ ] **Step 4: 통과 확인** — Run: `pnpm --filter web test && pnpm --filter web lint && pnpm --filter web build` → PASS.
- [ ] **Step 5: 커밋** — `git commit -m "feat(web): /simulate with situation buttons, presets and player controls"`

---

### Task 6: 홈 미리보기 교체 + 문서

**Files:**
- Modify: `apps/web/src/features/home/components/HomePreview.tsx`, `apps/web/README.md`, `apps/web/CLAUDE.md`, `CLAUDE.md`(루트), `docs/02-design/features/departure-assistant-lamp.design.md`, `docs/superpowers/plans/README.md`
- Test: `apps/web/test/HomePreview.test.tsx`, `apps/web/test/AppShell.test.tsx`(홈 렌더 케이스가 있으면 모킹 보강)

**Interfaces:**
- Consumes: `useTimelinePlayer(config, { initial: SCENARIOS.ITEM_MISSING_KEYS, loop: true })`, `LampScene`(`interactive={false}`), `STATE_LABELS`.
- Produces: `HomePreview()` — `'use client'`; `config = useLampStore(s => s.config)`; 캔버스 위 오버레이 좌상단 `${STATE_LABELS[state]} · 가상 미리보기`, 우상단 기존 ⤢ 링크(`aria-label="미리보기 확대"`, `/simulate`) 유지, 캔버스 아래 기존 문구 두 줄 유지("기다리고 있어요." → 상태별: IDLE "기다리고 있어요." / MISSING "두고 가는 물건을 알려 주고 있어요." / ALL_READY "모두 챙겼어요." / DOOR_WARNING "문이 열렸어요, 확인해 주세요." / CHECKING "확인하고 있어요."; 둘째 줄 그대로).

- [ ] **Step 1: 실패하는 테스트 작성** — `test/HomePreview.test.tsx` (dynamic·fiber 모킹, rAF stub)
```ts
it('renders the scene with the zoom link', ...)                 // link '미리보기 확대' href '/simulate', testid scene
it('shows the MISSING caption while the keys alert plays', ...)  // advance 3000 → '두고 가는 물건을 알려 주고 있어요.'
```
- [ ] **Step 2: 실패 확인** → FAIL.
- [ ] **Step 3: 구현** `HomePreview`.
- [ ] **Step 4: 문서 갱신**
  - `apps/web/README.md`: 환경변수 표에 `ANTHROPIC_API_KEY`(claude일 때 필수, 서버 전용) · `LLM_MODEL`(기본 `claude-opus-5-5`) 추가; "Claude 연결" 절: `.env.local`에 `LLM_PROVIDER=claude`, `ANTHROPIC_API_KEY=…` 넣고 재시작, 비용·rate limit 주의 한 줄; "가상 미리보기" 절: `/simulate` 버튼 6개와 프리셋, glb 교체는 §5.6, WebGL 없는 기기 폴백.
  - `apps/web/CLAUDE.md`·루트 `CLAUDE.md`: "`ANTHROPIC_API_KEY`/`OPENAI_API_KEY`는 Q3 결정 후 사용한다" → "`LLM_PROVIDER=claude`일 때 `ANTHROPIC_API_KEY`(서버 전용)와 선택적 `LLM_MODEL`을 읽는다. `OPENAI_API_KEY`는 읽지 않는다." 루트 PDCA 표 `simulation` 행 → `do`, 문서 `docs/superpowers/plans/2026-11-21-lamp-sim-claude.md`.
  - 설계서: §4.1 LLM 공급자 문단을 "**결정(2026-11-21, Q3)**: Claude Messages API, `@anthropic-ai/sdk`, 기본 모델 `claude-opus-5-5`(`LLM_MODEL`로 변경), 도구 `propose_lamp_plan` + `tool_choice auto`, 서버 측 폴백(`fallbacks: 'default'`), 거절·도구 미호출은 config 없이 메시지만"으로 교체; §11.1 Q3 → 결정 D5로 이동; §5.1 홈 행의 "Plan 3 전까지 정적 플레이스홀더" 삭제, §5.2 `HomePreview` 설명 갱신, §13 4번에 Plan 3 1차 완료 표시(`[~]` 유지, glb는 9번); Version History 0.5 행 추가.
  - `docs/superpowers/plans/README.md`: Plan 3 행을 이 파일로 교체(범위: Claude 어댑터, `/simulate`, 홈 `LampScene`, 상태 "진행 중").
- [ ] **Step 5: 전체 검증** — Run: `pnpm --filter web test && pnpm lint && pnpm --filter web build` → PASS.
- [ ] **Step 6: 커밋** — `git commit -m "feat(web): home preview plays the keys scenario; docs for Claude provider and simulator"`

---

## 부록 A. 범위 밖 (2차)

- Blender glTF 모델(`public/models/lamp.glb`) 로드와 `LampModel` 교체(§5.6). 1차는 프리미티브만.
- 3D 안 OLED 텍스트·LED 링 메시, 그림자, 포스트 프로세싱.
- 채팅 스트리밍 표시, 대화 압축, 프롬프트 캐싱(프롬프트가 짧아 효과 없음).
- `/customize/detail` 물건 방향 탭의 3D 라이브 미리보기.
