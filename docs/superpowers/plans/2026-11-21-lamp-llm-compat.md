# Plan 3b — 무료 LLM 공급자 (Gemini · Ollama, OpenAI 호환 어댑터) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** API 비용 없이 `/api/plan`을 실제 LLM으로 돌린다. Google Gemini(무료 등급)와 로컬 Ollama를 **OpenAI 호환 Chat Completions 어댑터 하나**로 지원하고, `LLM_PROVIDER=gemini|ollama`로 전환한다.

**Architecture:** `src/lib/llm/openaiCompat.ts`가 `PlanProvider`를 구현한다. `fetch`로 `${baseUrl}/chat/completions`에 `tools`(함수 `propose_lamp_plan`, 입력 스키마는 Claude 어댑터와 공유)를 보내고, 첫 `tool_calls`의 `arguments`를 파싱해 `planInput`으로 돌려준다. 검증·재시도·폴백은 기존 `runPlan` 파이프라인이 한다. 공급자별 차이(기본 URL, 키, 기본 모델, 예비 모델, 타임아웃, `<think>` 제거)는 `index.ts`의 프리셋으로만 표현한다. 시스템 프롬프트·도구 스키마 로더는 `planTool.ts`로 옮겨 Claude 어댑터와 공유한다. 새 npm 의존성 없음.

**Tech Stack:** Next.js 16.4, Node `fetch`, zod(파이프라인), Vitest 2 (node env, `fetch` 주입).

**Spec:** `docs/02-design/features/departure-assistant-lamp.design.md` v0.5 §4.1(요청·응답 계약, 도구 스키마, 재시도·폴백), §11(어댑터는 `src/lib/llm/<provider>.ts`), §11.1 D5. 검증된 사실(2026-11-21 curl 프로브): Gemini OpenAI 호환 엔드포인트 `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`가 우리 도구 스키마(내부 `$ref` 인라인)를 받아 `finish_reason: "tool_calls"`로 earbuds를 switchIndex 2에 넣은 설정을 반환했다(`gemini-3.1-flash-lite`, `gemini-3-flash-preview`). `gemini-flash-latest`·`gemini-3.8-flash`는 503(과부하)이 잦고, `gemini-2.5-flash`는 신규 사용자에게 404. `content`는 비어 올 수 있다.

## Global Constraints

- 공급자 어댑터는 `apps/web/src/lib/llm/<provider>.ts`에만 둔다. 라우트·스토어·UI·`pipeline.ts`는 바꾸지 않는다. 어댑터는 `planInput`을 검증하지 않는다.
- LLM 키는 서버 전용. `GEMINI_API_KEY`는 `process.env`에서만 읽고 로그·에러 메시지·응답에 싣지 않는다. Ollama는 키가 없다.
- 도구 스키마는 `packages/lamp-schema/schema/lamp-plan-input.schema.json`에서 로드(기존 `loadPlanToolSchema`)하며 복사본을 만들지 않는다. `calibration` 없음.
- 환경변수 이름: `LLM_PROVIDER=stub|claude|gemini|ollama`, `LLM_MODEL`(모든 공급자 공통 모델 덮어쓰기), `GEMINI_API_KEY`, `OLLAMA_BASE_URL`(기본 `http://localhost:11434/v1`).
- 프리셋 기본값: gemini → baseUrl `https://generativelanguage.googleapis.com/v1beta/openai`, 모델 `gemini-3.1-flash-lite`, 예비 `['gemini-3-flash-preview']`, 타임아웃 60 s. ollama → baseUrl `OLLAMA_BASE_URL ?? http://localhost:11434/v1`, 모델 `qwen3:8b`, 예비 없음, 타임아웃 180 s.
- UI 카피·메시지는 한국어. TDD. Conventional Commits. `pnpm --filter web test && pnpm --filter web lint` 통과, 마지막 태스크는 `pnpm --filter web build`도.

## Review Focus

1. Gemini 503/429 → 예비 모델로 1회 전환, 전부 실패하면 throw(라우트가 502 + 폴백). (Task 1 테스트 `falls back to the next model on 503`, `throws after all models fail`)
2. 키 미설정(gemini) → `ProviderNotConfiguredError`; 에러 메시지에 키 없음. (Task 1 테스트 `gemini without key throws ProviderNotConfiguredError`)
3. `tool_calls.arguments`가 깨진 JSON이면 `planInput: null` + 안내 메시지(파이프라인이 재시도하지 않도록 예외를 던지지 않는다). (Task 1 테스트 `malformed tool arguments → null planInput`)
4. Ollama qwen3가 `<think>…</think>`를 content에 섞어 보내면 제거해 메시지만 남긴다. (Task 1 테스트 `strips think tags`)
5. `finish_reason: 'content_filter'`(또는 `length`로 잘림) → config 없이 메시지. (Task 1 테스트 `content_filter → refusal notice`)

---

## 파일 구조

```
apps/web/src/lib/llm/
  planTool.ts        # PLAN_TOOL_NAME, SYSTEM_PROMPT, loadPlanToolSchema (claudePrompt에서 이동; claudePrompt는 re-export 유지)
  openaiCompat.ts    # createOpenAiCompatProvider(options) — PlanProvider
  index.ts           # getProvider: 'gemini' | 'ollama' 프리셋
apps/web/test/openaiCompatProvider.test.ts
```

---

### Task 1: OpenAI 호환 어댑터 + 프리셋

**Files:**
- Create: `apps/web/src/lib/llm/planTool.ts`, `apps/web/src/lib/llm/openaiCompat.ts`
- Modify: `apps/web/src/lib/llm/claudePrompt.ts`(공유 부분을 `planTool.ts`에서 가져와 re-export), `apps/web/src/lib/llm/index.ts`, `apps/web/.env.example`
- Test: `apps/web/test/openaiCompatProvider.test.ts`, `apps/web/test/stubProvider.test.ts`(getProvider 분기 2건)

**Interfaces:**
- Consumes: `PlanProvider`, `ProviderInput`, `ProviderOutput`, `ProviderNotConfiguredError`(`types.ts`); `DEFAULT_CONFIG`(`@lamp/schema`); `loadPlanToolSchema`, `SYSTEM_PROMPT`, `PLAN_TOOL_NAME`(`planTool.ts`).
- Produces:
  ```ts
  export interface OpenAiCompatOptions {
    id: string;                 // provider id ('gemini' | 'ollama')
    baseUrl: string;            // without trailing slash; '/chat/completions' appended
    apiKey?: string;            // Authorization: Bearer when present
    model: string;
    fallbackModels?: string[];  // tried in order on 429/503/network error
    timeoutMs?: number;         // default 60_000 (AbortController)
    fetch?: typeof fetch;       // injected in tests
    stripThinkTags?: boolean;   // default false; ollama preset true
  }
  export function createOpenAiCompatProvider(options: OpenAiCompatOptions): PlanProvider
  export const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai'
  export const GEMINI_DEFAULT_MODEL = 'gemini-3.1-flash-lite'
  export const GEMINI_FALLBACK_MODELS = ['gemini-3-flash-preview']
  export const OLLAMA_DEFAULT_BASE_URL = 'http://localhost:11434/v1'
  export const OLLAMA_DEFAULT_MODEL = 'qwen3:8b'
  ```
  `index.ts`: `gemini` → `GEMINI_API_KEY` 필수(없으면 `ProviderNotConfiguredError('gemini')`), `createOpenAiCompatProvider({ id:'gemini', baseUrl: GEMINI_BASE_URL, apiKey, model: env.LLM_MODEL?.trim() || GEMINI_DEFAULT_MODEL, fallbackModels: env.LLM_MODEL ? [] : GEMINI_FALLBACK_MODELS, timeoutMs: 60_000 })`; `ollama` → `createOpenAiCompatProvider({ id:'ollama', baseUrl: env.OLLAMA_BASE_URL?.trim() || OLLAMA_DEFAULT_BASE_URL, model: env.LLM_MODEL?.trim() || OLLAMA_DEFAULT_MODEL, timeoutMs: 180_000, stripThinkTags: true })`.

- [ ] **Step 1: `planTool.ts` 추출** — `claudePrompt.ts`의 `PLAN_TOOL_NAME`, `SYSTEM_PROMPT`, `loadPlanToolSchema`(과 `$ref` 인라인 로직)를 `planTool.ts`로 옮기고 `claudePrompt.ts`는 `export { PLAN_TOOL_NAME, SYSTEM_PROMPT, loadPlanToolSchema } from './planTool'`로 re-export + `getPlanTool()`만 유지. 기존 `claudeProvider.test.ts`가 그대로 통과해야 한다.

- [ ] **Step 2: 실패하는 테스트 작성** — `apps/web/test/openaiCompatProvider.test.ts` (`// @vitest-environment node`)

```ts
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, LampPlanInputSchema } from '@lamp/schema';
import { createOpenAiCompatProvider, GEMINI_BASE_URL, GEMINI_DEFAULT_MODEL, OLLAMA_DEFAULT_MODEL } from '@/lib/llm/openaiCompat';
import { PLAN_TOOL_NAME, SYSTEM_PROMPT } from '@/lib/llm/planTool';
import { getProvider, ProviderNotConfiguredError } from '@/lib/llm';

const { calibration: _c, ...plan } = DEFAULT_CONFIG;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const toolReply = (args: unknown, content: string | null = null, finish = 'tool_calls') =>
  json(200, { choices: [{ finish_reason: finish, message: { role: 'assistant', content, tool_calls: [{ id: 'c1', type: 'function', function: { name: PLAN_TOOL_NAME, arguments: typeof args === 'string' ? args : JSON.stringify(args) } }] } }] });
const textReply = (content: string, finish = 'stop') => json(200, { choices: [{ finish_reason: finish, message: { role: 'assistant', content } }] });
const mk = (responses: Response[], extra = {}) => {
  const fetchMock = vi.fn(); responses.forEach((r) => fetchMock.mockResolvedValueOnce(r));
  return { fetchMock, provider: createOpenAiCompatProvider({ id: 'gemini', baseUrl: GEMINI_BASE_URL, apiKey: 'g-key', model: GEMINI_DEFAULT_MODEL, fallbackModels: ['alt-model'], fetch: fetchMock as unknown as typeof fetch, ...extra }) };
};
const input = { messages: [{ role: 'user' as const, content: '나는 에어팟을 자주 두고다녀' }], currentConfig: null };

describe('openai-compatible provider', () => {
  it('posts chat/completions with bearer key, model, system prompt, tool and current config', async () => {
    const { fetchMock, provider } = mk([toolReply(plan)]);
    await provider.propose(input);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${GEMINI_BASE_URL}/chat/completions`);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer g-key');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe(GEMINI_DEFAULT_MODEL);
    expect(body.messages[0]).toEqual({ role: 'system', content: SYSTEM_PROMPT });
    expect(body.messages[1].role).toBe('user');
    expect(body.messages[1].content).toContain('현재 설정(JSON):');
    expect(body.messages[1].content).not.toContain('calibration');
    expect(body.messages[1].content).toContain('나는 에어팟을 자주 두고다녀');
    expect(body.tools[0].function.name).toBe(PLAN_TOOL_NAME);
    expect(JSON.stringify(body.tools[0].function.parameters)).not.toContain('$ref');
    expect(body.tool_choice).toBe('auto');
  });
  it('returns tool arguments as planInput and text as assistantMessage', async () => {
    const { provider } = mk([toolReply({ ...plan, name: '에어팟 우선' }, '에어팟을 먼저 챙기도록 바꿨어요.')]);
    const out = await provider.propose(input);
    expect(out.assistantMessage).toBe('에어팟을 먼저 챙기도록 바꿨어요.');
    expect(LampPlanInputSchema.parse(out.planInput).name).toBe('에어팟 우선');
  });
  it('uses the default message when the tool call has no text', async () => {
    const out = await mk([toolReply(plan)]).provider.propose(input);
    expect(out.assistantMessage).toBe('추천 설정을 만들었어요. 확인 후 적용해 주세요.');
  });
  it('returns null planInput for a text-only reply', async () => {
    const out = await mk([textReply('어떤 물건을 자주 잊으시나요?')]).provider.propose(input);
    expect(out).toEqual({ assistantMessage: '어떤 물건을 자주 잊으시나요?', planInput: null });
  });
  it('malformed tool arguments → null planInput with a notice', async () => {
    const out = await mk([toolReply('{not json')]).provider.propose(input);
    expect(out.planInput).toBeNull();
    expect(out.assistantMessage).toContain('다시');
  });
  it('content_filter → refusal notice', async () => {
    const out = await mk([textReply('', 'content_filter')]).provider.propose(input);
    expect(out.planInput).toBeNull();
    expect(out.assistantMessage).toContain('도와드리기 어려워요');
  });
  it('falls back to the next model on 503', async () => {
    const { fetchMock, provider } = mk([json(503, { error: { message: 'busy' } }), toolReply(plan)]);
    const out = await provider.propose(input);
    expect(out.planInput).not.toBeNull();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body as string).model).toBe('alt-model');
  });
  it('throws after all models fail without leaking the key', async () => {
    const { provider } = mk([json(503, {}), json(429, {})]);
    await expect(provider.propose(input)).rejects.toThrow(/gemini/);
    await expect(provider.propose(input)).rejects.not.toThrow(/g-key/);
  });
  it('does not fall back on 400', async () => {
    const { fetchMock, provider } = mk([json(400, { error: { message: 'bad schema' } }), toolReply(plan)]);
    await expect(provider.propose(input)).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('strips think tags', async () => {
    const { provider } = mk([textReply('<think>생각 중…</think>\n어떤 물건을 자주 잊으시나요?')], { stripThinkTags: true });
    expect((await provider.propose(input)).assistantMessage).toBe('어떤 물건을 자주 잊으시나요?');
  });
  it('appends validationFeedback as a final user turn', async () => {
    const { fetchMock, provider } = mk([toolReply(plan)]);
    await provider.propose({ ...input, validationFeedback: 'items: 최대 3개' });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.messages.at(-1).role).toBe('user');
    expect(body.messages.at(-1).content).toContain('items: 최대 3개');
  });
  it('omits Authorization without a key (ollama)', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(toolReply(plan));
    await createOpenAiCompatProvider({ id: 'ollama', baseUrl: 'http://localhost:11434/v1', model: OLLAMA_DEFAULT_MODEL, fetch: fetchMock as unknown as typeof fetch }).propose(input);
    expect((fetchMock.mock.calls[0][1].headers as Record<string, string>).Authorization).toBeUndefined();
  });
  it('getProvider presets', () => {
    expect(() => getProvider({ LLM_PROVIDER: 'gemini' })).toThrow(ProviderNotConfiguredError);
    expect(getProvider({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'k' }).id).toBe('gemini');
    expect(getProvider({ LLM_PROVIDER: 'ollama' }).id).toBe('ollama');
  });
});
```

- [ ] **Step 3: 실패 확인** — Run: `pnpm --filter web vitest run test/openaiCompatProvider.test.ts` → FAIL (module not found).

- [ ] **Step 4: `openaiCompat.ts` 구현**
  - 메시지: `[{ role:'system', content: SYSTEM_PROMPT }, ...turns]`; 첫 user 턴 content = `현재 설정(JSON):\n${JSON.stringify(currentConfig 없이 calibration 제거 ?? DEFAULT_CONFIG의 plan 부분)}\n\n${원문}`(문자열 하나 — Gemini 호환 엔드포인트는 user 턴에 블록 배열을 요구하지 않는다); 나머지 턴은 그대로; `validationFeedback`이 있으면 마지막 user 턴 `이전 제안이 검증에 실패했어요: ${feedback}\n문제를 고쳐서 propose_lamp_plan 도구를 다시 호출해 주세요.`
  - 요청 본문: `{ model, messages, tools: [{ type:'function', function: { name: PLAN_TOOL_NAME, description: '램프 설정 전체를 제안한다', parameters: loadPlanToolSchema() } }], tool_choice: 'auto' }`. `temperature` 등은 보내지 않는다.
  - 모델 순회: `[model, ...fallbackModels]`를 차례로 시도. 상태 429·5xx 또는 네트워크/타임아웃 에러면 다음 모델로; 그 외 4xx는 즉시 throw. 모두 실패하면 `new Error(\`${id}: all models failed (last status ${status})\`)` — 키·본문 포함 금지.
  - 응답: `choices[0]`; `finish_reason === 'content_filter'` → 거절 메시지(Claude와 동일 문구). `message.tool_calls`에서 `function.name === PLAN_TOOL_NAME`인 첫 항목의 `arguments`를 `JSON.parse`; 실패하면 `{ assistantMessage: '제안을 읽지 못했어요. 다시 말씀해 주시면 다시 만들어 볼게요.', planInput: null }`. `content`에서 `stripThinkTags`면 `/<think>[\s\S]*?<\/think>/g` 제거 후 trim. 텍스트 기본값은 Claude 어댑터와 동일.
  - 타임아웃: `AbortController` + `setTimeout(timeoutMs)`, finally clear.
- [ ] **Step 5: `index.ts` 프리셋 + `.env.example`** — `.env.example`에 `# LLM_PROVIDER=gemini|ollama 무료 대안`, `# GEMINI_API_KEY=`, `# OLLAMA_BASE_URL=http://localhost:11434/v1`, `# LLM_MODEL=` 주석 추가.
- [ ] **Step 6: 통과 확인** — Run: `pnpm --filter web test && pnpm --filter web lint` → PASS (claudeProvider·stubProvider 포함).
- [ ] **Step 7: 커밋** — `git commit -m "feat(web): OpenAI-compatible plan provider with Gemini and Ollama presets"`

---

### Task 2: 문서

**Files:**
- Modify: `apps/web/README.md`, `apps/web/CLAUDE.md`, `CLAUDE.md`(루트), `docs/02-design/features/departure-assistant-lamp.design.md`, `docs/superpowers/plans/README.md`

- [ ] **Step 1: README** — 환경변수 표에 `GEMINI_API_KEY`(gemini일 때 필수, 서버 전용), `OLLAMA_BASE_URL`(기본 `http://localhost:11434/v1`) 추가; `LLM_PROVIDER` 행을 `stub(기본) · claude · gemini · ollama`로; "Claude 연결" 절 아래에 "무료 공급자" 절: Gemini는 https://aistudio.google.com 에서 키 발급(무료 등급, 입력이 학습에 쓰일 수 있음), `.env.local`에 `LLM_PROVIDER=gemini`, `GEMINI_API_KEY=…`; Ollama는 `brew install ollama` → `ollama serve` → `ollama pull qwen3:8b` → `LLM_PROVIDER=ollama`, 로컬 전용(배포 불가), 첫 응답 느릴 수 있음; 모델 변경은 `LLM_MODEL`.
- [ ] **Step 2: CLAUDE.md ×2** — 환경변수 문장을 "`LLM_PROVIDER=stub|claude|gemini|ollama`. claude는 `ANTHROPIC_API_KEY`, gemini는 `GEMINI_API_KEY`(둘 다 서버 전용), ollama는 `OLLAMA_BASE_URL`(기본 localhost:11434/v1). `LLM_MODEL`은 공통. `OPENAI_API_KEY`는 읽지 않는다."로 교체.
- [ ] **Step 3: 설계서** — §4.1 D5 문단 끝에 "**무료 대안(2026-11-21, D6)**: OpenAI 호환 어댑터 `src/lib/llm/openaiCompat.ts`로 Gemini(`gemini-3.1-flash-lite`, 예비 `gemini-3-flash-preview`, 429/5xx 시 전환)와 Ollama(`qwen3:8b`, 로컬 전용, `<think>` 제거)를 지원한다. 요청·응답 계약과 도구 스키마는 동일." 추가; §11.1에 D6 행; §12 환경변수 줄에 `GEMINI_API_KEY`·`OLLAMA_BASE_URL` 추가; Version History `0.6 | 2026-11-21 | §4.1 무료 공급자 D6(Gemini·Ollama), §11.1·§12 갱신`.
- [ ] **Step 4: plans README** — Plan 3b 행 추가(이 파일, 범위 "OpenAI 호환 어댑터, Gemini·Ollama 프리셋", 트랙 A, 상태 "진행 중").
- [ ] **Step 5: 검증·커밋** — `pnpm --filter web build && pnpm lint` PASS → `git commit -m "docs: Gemini and Ollama as free LLM providers (D6)"`
