# 첫 방문 빈 상태 + 첫 실행 안내 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 저장된 설정이 없는 첫 방문자에게 기본 3종(지갑·열쇠·우산)이 어디에도 보이지 않게 하고, 네 단계 첫 실행 안내 카드로 처음 사용자를 설정 → 추천 적용 → 미리보기 → 램프 적용까지 데려간다.

**Architecture:** Zustand 스토어의 `config`를 `LampConfig | null`로 바꾸고(null = 미설정) `draft`는 항상 객체(`EMPTY_DRAFT`, 물건 0개)로 둔다. 각 화면은 null/빈 draft를 빈 상태 UI로 그리고, AI 공급자는 `currentConfig === null`을 "설정 없음"으로 프롬프트한다. 튜토리얼은 스토어 상태(메시지·설정·방문·적용)에서 파생된 4단계 체크리스트다.

**Tech Stack:** Next.js 16 App Router, React 19, Zustand 5 persist, zod 3, Vitest 2 + Testing Library, Tailwind 4. 작업 디렉터리 `apps/web`(명령은 모두 `apps/web`에서 실행).

**Spec:** `docs/superpowers/specs/2026-11-22-first-run-design.md`

## Global Constraints

- `@lamp/schema`는 바꾸지 않는다(`items.min(1).max(3)` 유지, `pnpm gen` 불필요).
- UI 카피는 한국어, OLED 문자열은 ASCII(`/^[\x20-\x7E]{1,10}$/`), label 1~12자.
- persist 이름 `lamp-config-v1`, `skipHydration: true` + `StoreHydrator` 패턴 유지. SSR HTML은 초기 상태(미설정)를 그린다.
- 설정의 유일한 소유자는 `src/store/useLampStore.ts`. 컴포넌트는 로컬 사본을 두지 않는다.
- 공급자 어댑터는 `src/lib/llm/<provider>.ts`에만. 키·codex 출력은 로그에 남기지 않는다.
- 커밋은 Conventional Commits(`feat(web): …`, `test(web): …`, `docs(web): …`), 끝에 `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`.
- Task 1~4는 각 태스크가 지정한 테스트 파일만 통과시키면 된다(`config: null`을 아직 모르는 소비자 때문에 `tsc`·전체 스위트는 Task 5 Step 4에서 처음 녹색이 된다). 리뷰어는 Task 1~4에서 다른 파일의 타입 오류를 결함으로 보지 않는다.
- 테스트: `pnpm --filter ./apps/web test -- <file>`; 전체 `pnpm --filter ./apps/web test`, 타입 `pnpm --filter ./apps/web exec tsc --noEmit`, 린트 `pnpm --filter ./apps/web lint`.

## Review Focus

1. 기존 방문자(v2 저장본, 사용자가 바꾼 설정)가 업데이트 후에도 설정을 잃지 않는다 → Task 1 `migrate` 테스트.
2. v2 저장본이 손대지 않은 `DEFAULT_CONFIG`이면 미설정으로 바뀐다(기본 3종이 "내 설정"으로 둔갑하지 않음) → Task 1 테스트.
3. 미설정 상태에서 공급자 실패(502)·검증 2회 실패 시 기본 3종이 추천 카드로 새어 나오지 않는다 → Task 2 pipeline/route 테스트.
4. 물건 2개가 모두 `id: 'custom'`이어도 ItemsPanel 행이 각각 렌더되고 삭제가 맞는 행을 지운다 → Task 4 테스트.
5. `/apply`에서 설정이 없으면 전송 단계에 도달할 수 없다 → Task 5 ApplySteps 테스트.

---

### Task 1: 스토어 — `config: LampConfig | null`, `EMPTY_DRAFT`, 튜토리얼 상태, persist v3, `useHydrated`

**Files:**
- Modify: `apps/web/src/store/useLampStore.ts`
- Modify: `apps/web/src/store/selectors.ts`
- Create: `apps/web/src/store/useHydrated.ts`
- Test: `apps/web/test/useLampStore.test.ts`, `apps/web/test/hydration.test.tsx`

**Interfaces:**
- Produces (store):
  ```ts
  export const EMPTY_DRAFT: LampConfig; // { ...DEFAULT_CONFIG, name: '내 설정', items: [] }
  export interface TutorialState { dismissed: boolean; simulateVisited: boolean; applied: boolean }
  export const INITIAL_TUTORIAL: TutorialState; // all false
  interface LampStore {
    config: LampConfig | null; draft: LampConfig; messages: ChatMessage[]; proposal: LampConfig | null;
    tutorial: TutorialState;
    updateDraft(patch: (c: LampConfig) => LampConfig): void;
    saveDraft(): void;        // LampConfigSchema.safeParse(draft) 성공 시에만 config = draft
    discardDraft(): void;     // draft = config ?? EMPTY_DRAFT
    setConfig(next: LampConfig): void;
    resetConfig(): void;      // config = null, draft = EMPTY_DRAFT
    addMessage(...): ChatMessage; setProposal(c): void; acceptProposal(): void; clearChat(): void;
    dismissTutorial(): void; restartTutorial(): void; markSimulateVisited(): void; markApplied(): void;
  }
  ```
- Produces (selectors): `selectIsDirty(s: { draft: LampConfig; config: LampConfig | null }): boolean`; 기존 `selectConfigIssues`, `selectEnabledItems`, `deepEqual` 유지.
- Produces: `useHydrated(): boolean` in `src/store/useHydrated.ts` — `useLampStore.persist.hasHydrated()`를 초기값으로, `persist.onFinishHydration`을 구독해 true로 바뀐다(`useSyncExternalStore` 또는 `useState`+`useEffect`; 서버 스냅샷은 false).

- [ ] **Step 1: 기존 테스트를 새 계약으로 고치고 새 테스트를 추가한다** (`test/useLampStore.test.ts`)

```ts
// beforeEach: localStorage.clear(); useLampStore.getState().resetConfig(); clearChat(); setProposal(null); restartTutorial();
it('starts unconfigured: config null, draft EMPTY_DRAFT, not dirty', () => {
  const s = useLampStore.getState();
  expect(s.config).toBeNull();
  expect(s.draft).toEqual(EMPTY_DRAFT);
  expect(s.draft.items).toEqual([]);
  expect(selectIsDirty(s)).toBe(false);
});
it('saveDraft refuses an invalid draft (no items) and keeps config null', () => {
  useLampStore.getState().updateDraft((c) => ({ ...c, name: '출근용' }));
  useLampStore.getState().saveDraft();
  expect(useLampStore.getState().config).toBeNull();
});
it('saveDraft stores a valid draft', () => {
  useLampStore.getState().updateDraft(() => DEFAULT_CONFIG);
  useLampStore.getState().saveDraft();
  expect(useLampStore.getState().config).toEqual(DEFAULT_CONFIG);
  expect(selectIsDirty(useLampStore.getState())).toBe(false);
});
it('discardDraft returns to EMPTY_DRAFT when unconfigured', () => {
  useLampStore.getState().updateDraft((c) => ({ ...c, name: 'x' }));
  useLampStore.getState().discardDraft();
  expect(useLampStore.getState().draft).toEqual(EMPTY_DRAFT);
});
it('tutorial flags persist and restart clears them', () => {
  const s = useLampStore.getState();
  s.markSimulateVisited(); s.markApplied(); s.dismissTutorial();
  expect(useLampStore.getState().tutorial).toEqual({ dismissed: true, simulateVisited: true, applied: true });
  expect(JSON.parse(localStorage.getItem('lamp-config-v1')!).state.tutorial.applied).toBe(true);
  useLampStore.getState().restartTutorial();
  expect(useLampStore.getState().tutorial).toEqual(INITIAL_TUTORIAL);
});
it('migrates a v2 store: a changed config is kept, an untouched DEFAULT_CONFIG becomes null', async () => {
  // persist.rehydrate() 후 확인. 두 케이스: config name '출근용' → 유지; config === DEFAULT_CONFIG → null, draft EMPTY_DRAFT
});
it('merge: invalid persisted config → null, tutorial of wrong shape → INITIAL_TUTORIAL', async () => { /* version 3 payload with config: { bogus: 1 }, tutorial: 'x' */ });
```
기존 `'starts with DEFAULT_CONFIG…'`, `'setConfig and resetConfig…'`(resetConfig → `config` null 기대로 바꿈), `'acceptProposal…'`은 유지·수정한다. `renamed`는 `{ ...DEFAULT_CONFIG, name: '출근용' }` 그대로.

- [ ] **Step 2: 실패 확인** — `pnpm --filter ./apps/web test -- useLampStore` → `EMPTY_DRAFT`/`restartTutorial` 미정의로 FAIL.

- [ ] **Step 3: `useLampStore.ts` 구현** — Interfaces대로. `persist` `version: 3`, `partialize`에 `tutorial`, `migrate(persisted, version)`: `version < 2`는 기존 로직 후 v3 처리로 이어가고, `version < 3`이면 `LampConfigSchema.safeParse(config)` 성공 && `!deepEqual(config, DEFAULT_CONFIG)`일 때만 config 유지, 아니면 `config: null`. `merge`: config 실패 → `null`, draft 실패 → `config ?? EMPTY_DRAFT`, tutorial은 세 필드가 boolean인 객체일 때만 수용. `deepEqual`은 `./selectors`에서 import(순환 없음: selectors는 store를 import하지 않는다).

- [ ] **Step 4: `selectors.ts`** — `selectIsDirty`를 `config === null ? !deepEqual(draft, EMPTY_DRAFT) : !deepEqual(draft, config)`로. `EMPTY_DRAFT`는 순환을 피하기 위해 `src/store/emptyDraft.ts`에 두고 store와 selectors가 둘 다 import한다(store에서 re-export).

- [ ] **Step 5: `useHydrated.ts` 작성** — Interfaces대로.

- [ ] **Step 6: `test/hydration.test.tsx` 갱신** — 저장 페이로드를 `version: 3`, `tutorial: INITIAL_TUTORIAL` 포함으로 바꾼다. 첫 클라이언트 렌더가 서버 HTML(미설정: `ItemsCard`의 "아직 챙길 물건이 없어요" 또는 수화 전 스켈레톤)과 같고 수화 후 '저장된물건'이 보이는지 확인한다(ItemsCard 빈 상태 카피는 Task 3에서 넣으므로, 이 단계에서는 "수화 후 '저장된물건' 표시"만 단언하고 Task 3에서 빈 상태 단언을 추가).

- [ ] **Step 7: 테스트 통과 + 타입** — `pnpm --filter ./apps/web test -- useLampStore hydration` PASS. `pnpm --filter ./apps/web exec tsc --noEmit`는 아직 다른 소비자(`HomePreview`, `ItemsCard`, `SettingsHub`, `SettingsSummary`, `SendStep`, `DoneStep`, `useChat`)에서 null 오류가 난다 — 예상된 상태. 다음 태스크들이 고친다. 이 태스크의 커밋 전에는 `test -- useLampStore hydration`만 통과시킨다.

- [ ] **Step 8: Commit** — `feat(web): store starts unconfigured (config null, EMPTY_DRAFT) with persisted tutorial state`

---

### Task 2: AI 파이프라인 — "설정 없음" 프롬프트, 스텁, 폴백 없음

**Files:**
- Modify: `apps/web/src/lib/llm/planTool.ts`, `claude.ts:34-37`, `codex.ts:42-51`, `openaiCompat.ts:45-48`, `stub.ts`
- Modify: `apps/web/src/lib/plan/pipeline.ts`, `apps/web/src/app/api/plan/route.ts`
- Test: `apps/web/test/planTool.test.ts`(new), `stubProvider.test.ts`, `planPipeline.test.ts`, `planRoute.test.ts`, `claudeProvider.test.ts`, `codexProvider.test.ts`, `openaiCompatProvider.test.ts`

**Interfaces:**
- Produces: `export function describeCurrentConfig(currentConfig: LampConfig | null): string` in `planTool.ts` — null이면 정확히 `'현재 설정: 없음(처음 설정입니다. 사용자가 말한 물건만으로 새 설정을 만듭니다.)'`, 아니면 `현재 설정(JSON):\n${JSON.stringify(plan)}`(calibration 제외). 세 공급자가 이것만 쓴다.
- Produces: `export const FALLBACK_MESSAGE_EMPTY = '제안을 만들지 못했어요. 다시 말해 주시거나 직접 설정에서 물건을 추가해 주세요.'`; `fallbackConfig(current: LampConfig | null): LampConfig | null`(null → null); `export function fallbackResponse(current: LampConfig | null): PlanResponse` — `{ assistantMessage: current ? FALLBACK_MESSAGE : FALLBACK_MESSAGE_EMPTY, config: fallbackConfig(current), configChanged: current !== null }`. `runPlan`과 route 502가 둘 다 이것을 쓴다.
- Stub: `export const STUB_ASK_ITEMS = '어떤 물건을 자주 잊으시나요? 예: 지갑, 열쇠, 우산, 에어팟'`.

- [ ] **Step 1: 테스트 작성**

`test/planTool.test.ts`:
```ts
it('describes a null config as 없음 without any item names', () => {
  const t = describeCurrentConfig(null);
  expect(t).toBe('현재 설정: 없음(처음 설정입니다. 사용자가 말한 물건만으로 새 설정을 만듭니다.)');
  expect(t).not.toContain('지갑');
});
it('serializes a config without calibration', () => {
  const t = describeCurrentConfig(DEFAULT_CONFIG);
  expect(t.startsWith('현재 설정(JSON):')).toBe(true);
  expect(t).not.toContain('calibration');
});
```
`stubProvider.test.ts`: `'keeps the current config…'`를 두 개로 교체 —
```ts
it('asks for items when unconfigured and nothing is mentioned', async () => {
  const out = await ask('안녕');
  expect(out.planInput).toBeNull();
  expect(out.assistantMessage).toBe(STUB_ASK_ITEMS);
});
it('keeps the current config when configured and nothing matches', async () => {
  const out = await createStubProvider().propose({ messages: [{ role: 'user', content: '안녕' }], currentConfig: DEFAULT_CONFIG });
  expect(LampPlanInputSchema.parse(out.planInput).items).toEqual(DEFAULT_CONFIG.items);
});
```
`planPipeline.test.ts` 추가:
```ts
it('does not fall back to defaults when unconfigured', async () => {
  const { provider } = fake({ assistantMessage: 'a', planInput: bad }, { assistantMessage: 'b', planInput: bad });
  const res = await runPlan(provider, { ...req, currentConfig: null });
  expect(res).toEqual({ assistantMessage: FALLBACK_MESSAGE_EMPTY, config: null, configChanged: false });
});
```
`planRoute.test.ts` 추가: provider가 throw하고 `currentConfig: null`이면 502 body `{ error: 'provider_failed', config: null, assistantMessage: FALLBACK_MESSAGE_EMPTY }`.
세 공급자 테스트에 각각 1개 추가: `currentConfig: null`로 호출하면 요청 본문/프롬프트에 `'현재 설정: 없음'`이 들어가고 `'지갑'`이 없다(claude: 첫 user content text; openaiCompat: 첫 user message; codex: `buildPrompt` 결과).

- [ ] **Step 2: 실패 확인** — `pnpm --filter ./apps/web test -- planTool stubProvider planPipeline planRoute claudeProvider codexProvider openaiCompatProvider` → FAIL.

- [ ] **Step 3: 구현** — `describeCurrentConfig` 추가 후 세 공급자의 `const { calibration, ...plan } = currentConfig ?? DEFAULT_CONFIG; … configText` 블록을 호출 한 줄로 교체(`DEFAULT_CONFIG` import 제거). `stub.ts` `propose`: `currentConfig === null && mentioned.length === 0`이면 `{ assistantMessage: STUB_ASK_ITEMS, planInput: null }`; 그 외 `base = currentConfig ?? DEFAULT_CONFIG` 유지(물건은 `reorderItems`가 언급분으로 덮는다). `pipeline.ts`에 `fallbackResponse` 추가, `runPlan` 끝과 route 502가 사용.

- [ ] **Step 4: 통과 확인** — 같은 명령 PASS. `useChat.ts`의 502 분기는 `body.config`가 null이면 setProposal을 건너뛰므로 변경 불필요.

- [ ] **Step 5: Commit** — `feat(web): unconfigured chat sends "설정 없음" and never falls back to default items`

---

### Task 3: 홈 — 빈 상태 카드, 미리보기 분기, 첫 실행 안내

**Files:**
- Modify: `apps/web/src/features/home/components/ItemsCard.tsx`, `HomePreview.tsx`, `apps/web/src/app/page.tsx`
- Create: `apps/web/src/features/home/components/FirstRunGuide.tsx`, `apps/web/src/features/home/lib/tutorialSteps.ts`, `apps/web/src/components/ui/EmptyState.tsx`
- Test: `apps/web/test/ItemsCard.test.tsx`(new), `HomePreview.test.tsx`, `FirstRunGuide.test.tsx`(new), `tutorialSteps.test.ts`(new), `hydration.test.tsx`

**Interfaces:**
- Consumes: Task 1 store/`useHydrated`.
- Produces: `EmptyState({ title, description?, links: { href: string; label: string }[] })` — `Card` 안에 제목·설명·링크 버튼(`LINK_SECONDARY` 스타일). 다른 화면(Task 5)도 쓴다.
- Produces (`tutorialSteps.ts`, 순수):
  ```ts
  export type TutorialStepId = 'say' | 'accept' | 'preview' | 'apply';
  export interface TutorialStep { id: TutorialStepId; title: string; href: string; action: string }
  export const TUTORIAL_STEPS: TutorialStep[]; // 순서대로:
  // { id:'say', title:'자주 잊는 물건 말하기', href:'/chat', action:'대화 시작' }
  // { id:'accept', title:'추천 설정 확인하고 적용', href:'/chat', action:'추천 보기' }
  // { id:'preview', title:'미리보기에서 램프 동작 보기', href:'/simulate', action:'미리보기 열기' }
  // { id:'apply', title:'램프에 보내기 (소유자)', href:'/apply', action:'램프에 보내기' }
  export function tutorialDone(s: { messages: ChatMessage[]; config: LampConfig | null; tutorial: TutorialState }): Record<TutorialStepId, boolean>;
  export function tutorialVisible(s: 같은 인자): boolean; // !dismissed && 미완료 단계 존재
  ```
- `FirstRunGuide()`: 수화 전/비표시면 `null`. 제목 "처음 오셨네요. 네 단계면 끝나요", `<ol>`에 네 단계(완료 `✓`, 현재 단계 `aria-current="step"`, 현재 단계에만 Link 버튼), 하단 `Button variant="ghost"` "건너뛰기" → `dismissTutorial()`.
- `TutorialRestart()`(같은 파일 export): 수화 후 `tutorialVisible === false`일 때만 `text-muted` ghost 버튼 "튜토리얼 다시 보기" → `restartTutorial()`. `page.tsx`가 `FirstRunGuide`를 제목 블록 아래, `TutorialRestart`를 맨 아래에 둔다.
- `HomePreview`: `config === null` → `EmptyPreview`(LampScene pan 90, tilt 90, led 0, remaining [false,false,false], doorOpen false, itemLabels ['','',''], oledText null, interactive false, overlay "설정 전 · 가상 미리보기"; 아래 문구 "설정하면 램프 동작을 미리 볼 수 있어요."); 그 외 기존 내용을 `ConfiguredPreview({ config })`로 옮긴다. 확대 링크는 설정 있을 때만.
- `ItemsCard`: 수화 전 `<div className="h-40 rounded-card bg-soft" />`; `config === null` → `EmptyState title="아직 챙길 물건이 없어요" links=[{/chat,'대화로 정하기'},{/customize/items,'직접 설정'}]`; 그 외 기존 목록.

- [ ] **Step 1: 테스트 작성**

`tutorialSteps.test.ts`:
```ts
const base = { messages: [], config: null, tutorial: INITIAL_TUTORIAL };
it('nothing done on a fresh store, guide visible', () => {
  expect(tutorialDone(base)).toEqual({ say: false, accept: false, preview: false, apply: false });
  expect(tutorialVisible(base)).toBe(true);
});
it('say = user message, accept = config saved, preview/apply = flags', () => {
  const s = { messages: [{ id: '1', role: 'user' as const, content: '에어팟', createdAtMs: 0 }], config: DEFAULT_CONFIG,
    tutorial: { dismissed: false, simulateVisited: true, applied: false } };
  expect(tutorialDone(s)).toEqual({ say: true, accept: true, preview: true, apply: false });
});
it('hidden when dismissed or when all four are done', () => { /* 두 케이스 */ });
```
`FirstRunGuide.test.tsx`(store를 `setState`로 세팅, `useLampStore.persist`는 테스트 환경에서 `hasHydrated()`가 false일 수 있으므로 `vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(true)` 또는 `await useLampStore.persist.rehydrate()` 후 렌더):
```ts
it('shows four steps with the first as current and a 대화 시작 link', () => { /* getAllByRole('listitem').length === 4; getByRole('link',{name:'대화 시작'}).href === '/chat'; 현재 단계 aria-current="step" */ });
it('marks done steps and moves the action to the next one', () => { /* messages 1개 + config 저장 → 링크 '미리보기 열기' */ });
it('건너뛰기 hides the guide and shows 튜토리얼 다시 보기, which brings it back', () => { /* click → queryByText('처음 오셨네요…') null; TutorialRestart 버튼 click → 다시 보임 */ });
```
`ItemsCard.test.tsx`: 미설정 → "아직 챙길 물건이 없어요" + 두 링크; `setConfig(DEFAULT_CONFIG)` → 3개 항목 + "준비 항목 변경".
`HomePreview.test.tsx`: beforeEach의 `resetConfig()`를 `setConfig(DEFAULT_CONFIG)`로 바꾸고, 새 테스트 `'renders the idle scene with 설정 전 overlay when unconfigured'`(resetConfig 후 렌더 → `getByText(/설정 전/)`, 확대 링크 없음).
`hydration.test.tsx`: 서버 HTML에 '저장된물건'이 없고 수화 후에 보이는지(기존 단언 유지).

- [ ] **Step 2: 실패 확인** — `pnpm --filter ./apps/web test -- tutorialSteps FirstRunGuide ItemsCard HomePreview hydration` → FAIL.

- [ ] **Step 3: 구현** — Interfaces대로. `EmptyState`는 `Card` + `LINK_SECONDARY`(SettingsHub의 문자열을 `src/components/ui/linkStyles.ts`로 옮겨 `export const LINK_SECONDARY`, `LINK_PRIMARY`; SettingsHub/SettingsSummary는 import로 바꾼다).

- [ ] **Step 4: 통과 확인** — 같은 명령 PASS.

- [ ] **Step 5: Commit** — `feat(web): home empty state and four-step first-run guide`

---

### Task 4: 직접 설정 — 물건 추가·삭제, 빈 목록, 이슈 문구

**Files:**
- Modify: `apps/web/src/features/customize/components/ItemsPanel.tsx`, `apps/web/src/lib/labels.ts:63-80`
- Create: `apps/web/src/features/customize/lib/itemSlots.ts`
- Test: `apps/web/test/itemSlots.test.ts`(new), `customize.test.tsx`

**Interfaces:**
- Produces (`itemSlots.ts`, 순수):
  ```ts
  export const MAX_ITEMS = 3;
  export function nextSwitchIndex(items: ItemSlot[]): 0 | 1 | 2 | null; // 비어 있는 가장 작은 번호, 없으면 null
  export function addItem(items: ItemSlot[], input: { label: string; oledLabel: string }): ItemSlot[]; // id 'custom', enabled true, switchIndex = nextSwitchIndex; 3개면 그대로 반환
  export function removeItem(items: ItemSlot[], index: number): ItemSlot[];
  ```
- `describeIssue`: `path` `['items']` && `code === 'too_small'` → `'물건을 1개 이상 추가해 주세요'`; `['items']` && `too_big` → `'물건은 3개까지 넣을 수 있어요'`.
- ItemsPanel: 행 `key={item.switchIndex}`; 행마다 `Button variant="ghost" aria-label="${label} 삭제"` "삭제"; 표 아래 `Button variant="secondary"` "물건 추가"(3개면 `disabled` + 옆에 `text-muted` "받침판은 3개까지"); 클릭 시 인라인 폼(이름 input `aria-label="새 물건 이름"` maxLength 12, OLED input `aria-label="새 물건 OLED 영문"` placeholder `Wallet` maxLength 10 pattern ASCII, 받침판 select 기본 `nextSwitchIndex`, 버튼 "추가"는 이름·OLED가 비면 disabled, "취소"); 0개면 표 대신 `<p>` "아직 물건이 없어요. 물건 추가를 눌러 시작해요."

- [ ] **Step 1: 테스트 작성**

`itemSlots.test.ts`: `nextSwitchIndex([])===0`, `[{switchIndex:0},{switchIndex:2}]`→1, 3개→null; `addItem` 결과 `{ id:'custom', label:'텀블러', oledLabel:'Tumbler', enabled:true, switchIndex:0 }`; 3개에 addItem → 같은 배열; `removeItem(items,1)`가 가운데를 지운다.
`customize.test.tsx`(기존 패턴 따라 ItemsPanel 렌더):
```ts
it('starts empty, adds a custom item via the form, and enables 저장', async () => {
  // resetConfig → '아직 물건이 없어요' 보임, '저장하고 설정 메인화면으로' disabled, alert '물건을 1개 이상 추가해 주세요'
  // '물건 추가' 클릭 → 이름 '텀블러', OLED 'Tumbler' 입력 → '추가' → 행 '1. 텀블러' + '받침판 1' → 저장 버튼 enabled
});
it('renders two custom items separately and 삭제 removes the right one', () => {
  // draft items: custom/텀블러/0, custom/도시락/1 → '도시락 삭제' 클릭 → '텀블러'만 남음
});
it('disables 물건 추가 at three items', () => { /* setConfig(DEFAULT_CONFIG) → 버튼 disabled, '받침판은 3개까지' */ });
```
`labels` 테스트가 있으면 거기에, 없으면 `customize.test.tsx`에 `describeIssue({ path:['items'], code:'too_small', message:'' })` 단언 추가.

- [ ] **Step 2: 실패 확인** — `pnpm --filter ./apps/web test -- itemSlots customize` → FAIL.
- [ ] **Step 3: 구현** — Interfaces대로.
- [ ] **Step 4: 통과 확인** — PASS.
- [ ] **Step 5: Commit** — `feat(web): add and remove items in 직접 설정, empty list state`

---

### Task 5: 미리보기·설정·적용 빈 상태, 튜토리얼 완료 기록, 처음 상태로 되돌리기

**Files:**
- Modify: `apps/web/src/features/simulate/components/SimulatePanel.tsx`, `apps/web/src/features/customize/components/SettingsHub.tsx`, `SettingsSummary.tsx`, `apps/web/src/features/apply/components/ApplySteps.tsx`, `SendStep.tsx`, `DoneStep.tsx`, `apps/web/src/features/chat/hooks/useChat.ts`(타입만, 필요 시)
- Test: `apps/web/test/SimulatePanel.test.tsx`, `applySteps.test.tsx`, `customize.test.tsx`, `useChat.test.ts`, `useDevice.test.ts`

**Interfaces:**
- Consumes: Task 1 액션들, Task 3 `EmptyState`.
- `SimulatePanel`: `draft.items.length === 0` → `EmptyState title="먼저 설정을 만들어 주세요" description="물건을 정하면 램프 동작을 미리 볼 수 있어요." links=[{/chat,'대화로 정하기'},{/customize/items,'직접 설정'}]`; 아니면 기존 화면을 `ConfiguredSimulate({ draft })`로 분리하고 그 안에서 `useEffect(() => markSimulateVisited(), [])`.
- `ApplySteps`: `config === null` → 같은 `EmptyState`(설명 "설정을 저장한 뒤 램프에 보낼 수 있어요."); `onSent`에서 `markApplied()`를 `go(4)` 전에 호출. `SendStep`/`DoneStep`은 `config`가 null이면 렌더되지 않으므로 `config!`가 아니라 상위에서 non-null로 좁힌 값을 prop `config: LampConfig`로 받는다(`SendStep({ config, … })`, `DoneStep`은 `useLampStore.getState().config`를 비교할 때 null → match false).
- `SettingsHub`: `names`가 비면 desc `'아직 물건이 없어요 · 추가해 주세요'`; 하단 `Button variant="ghost"` "처음 상태로 되돌리기" → `Dialog`(`src/components/ui/Dialog`) 제목 "모든 설정을 지울까요?", 본문 "저장된 설정과 대화가 사라지고 첫 방문 상태로 돌아가요.", 버튼 "취소"/"지우기"(`resetConfig()` + `clearChat()` + `restartTutorial()` + toast '처음 상태로 돌아왔어요').
- `SettingsSummary`: `config === null` → `EmptyState title="저장된 설정이 없어요" links=[{/chat,'대화로 정하기'},{/customize/items,'직접 설정'}]`(readOnly일 때도 동일).

- [ ] **Step 1: 테스트 작성**

`SimulatePanel.test.tsx`: beforeEach의 설정 세팅을 확인·수정하고 추가 —
```ts
it('shows 먼저 설정을 만들어 주세요 when the draft has no items', () => { /* resetConfig → 두 링크, 저장 버튼 없음 */ });
it('marks simulateVisited when rendering a configured draft', () => { /* setConfig(DEFAULT_CONFIG) → render → tutorial.simulateVisited true */ });
```
`applySteps.test.tsx`: beforeEach `resetConfig()` → `setConfig(DEFAULT_CONFIG)`로; 추가 `'blocks the steps when unconfigured'`(resetConfig → '먼저 설정을 만들어 주세요', '연결' 단계 없음)와 `'marks applied after a successful send'`(기존 전송 성공 테스트 흐름 끝에 `tutorial.applied === true`).
`customize.test.tsx`: `'SettingsHub resets to first visit after confirmation'`(setConfig + addMessage → 버튼 → 다이얼로그 '지우기' → config null, messages []), `'SettingsSummary shows 저장된 설정이 없어요 when unconfigured'`.
`useChat.test.ts`, `useDevice.test.ts`: `resetConfig()` 기대가 DEFAULT_CONFIG인 곳을 `setConfig(DEFAULT_CONFIG)`로; useChat에 `'sends currentConfig null when unconfigured'` 추가(fetch body 확인).

- [ ] **Step 2: 실패 확인** — `pnpm --filter ./apps/web test -- SimulatePanel applySteps customize useChat useDevice` → FAIL.
- [ ] **Step 3: 구현** — Interfaces대로.
- [ ] **Step 4: 전체 통과** — `pnpm --filter ./apps/web test` 전부 PASS, `pnpm --filter ./apps/web exec tsc --noEmit` 오류 0, `pnpm --filter ./apps/web lint` 오류 0.
- [ ] **Step 5: Commit** — `feat(web): empty states for simulate/settings/apply, tutorial completion marks, reset to first visit`

---

### Task 6: 문서, 전체 검증, 브라우저 확인

**Files:**
- Modify: `docs/02-design/features/departure-assistant-lamp.design.md`(401행 진입 경로 단락, 544행 오류 표, 결정 표 D8), `apps/web/CLAUDE.md`(스토어 규칙 한 줄), `docs/superpowers/plans/README.md`(행 추가), 루트 `CLAUDE.md` PDCA 표 `web-app` 문서에 이 계획 추가

- [ ] **Step 1: 문서 수정** — 설계서 401행 뒤: "첫 방문은 저장된 설정이 없는 상태로 시작한다(스토어 `config: null`). 홈 상단 첫 실행 안내 카드가 네 단계(물건 말하기 → 추천 적용 → 미리보기 → 램프 적용)를 실제 진행 상태로 체크하며, 건너뛰기/다시 보기가 있다. 설정이 없을 때 AI에는 '현재 설정: 없음'을 보내고 폴백 기본 설정을 쓰지 않는다." 오류 표 544행: "폴백 DEFAULT_CONFIG(설정이 있을 때만) · 설정 없으면 config null + 재요청 안내". 결정 D8(2026-11-22): 첫 방문 빈 상태·첫 실행 안내, 근거 = 바이브 프로토타이핑 전제. `apps/web/CLAUDE.md` 6행 뒤: "`config`는 `LampConfig | null`(null = 미설정), `draft`는 항상 객체(`EMPTY_DRAFT`, 물건 0개 가능, 저장은 스키마 통과 시에만)." README 표에 `| Plan 5 — 첫 방문 빈 상태 + 첫 실행 안내 | [2026-11-22-lamp-first-run.md] | config null, 안내 카드 4단계, 물건 추가·삭제, 설정 없음 프롬프트 | A | 구현 중 |`.
- [ ] **Step 2: 전체 검증** — 저장소 루트에서 `tools/check.sh` 실행, 모두 통과.
- [ ] **Step 3: 브라우저 확인(Orca 내장 브라우저, 개발 서버 `apps/web` 포트 3000)** — DevTools 없이 localStorage 초기화: `orca exec --command "eval localStorage.clear()"` 후 `orca goto --url http://localhost:3000`. 확인 항목: 홈에 안내 카드 1단계 현재·물건 카드 "아직 챙길 물건이 없어요"·미리보기 "설정 전"; 채팅에 "에어팟만" 전송 → 추천 카드에 에어팟만 → "이 설정 적용" → 홈 2단계 ✓, 물건 카드 에어팟; `/simulate` 방문 → 3단계 ✓; `/customize/items`에서 "물건 추가"로 텀블러 추가·저장; `/customize` "처음 상태로 되돌리기" → 첫 화면 복귀. 스크린샷 `orca screenshot`.
- [ ] **Step 4: Commit** — `docs(web): first-run empty state and guide (D8), plan index`
