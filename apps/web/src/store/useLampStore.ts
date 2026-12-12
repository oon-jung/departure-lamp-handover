import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import { DEFAULT_CONFIG, LampConfigSchema, type LampConfig } from '@lamp/schema';
import { EMPTY_DRAFT } from './emptyDraft';
import { deepEqual } from './selectors';

export { EMPTY_DRAFT };

export interface TutorialState {
  /** 환영 팝업에서 "시작하기"를 눌렀다. false면 환영 팝업이 뜬다. */
  started: boolean;
  dismissed: boolean;
  simulateVisited: boolean;
  applied: boolean;
}

export const INITIAL_TUTORIAL: TutorialState = {
  started: false,
  dismissed: false,
  simulateVisited: false,
  applied: false,
};

function parseTutorial(v: unknown): TutorialState {
  if (typeof v !== 'object' || v === null) return INITIAL_TUTORIAL;
  const t = v as Record<string, unknown>;
  if (
    typeof t.dismissed !== 'boolean' ||
    typeof t.simulateVisited !== 'boolean' ||
    typeof t.applied !== 'boolean'
  ) {
    return INITIAL_TUTORIAL;
  }
  return {
    started: t.started === true,
    dismissed: t.dismissed,
    simulateVisited: t.simulateVisited,
    applied: t.applied,
  };
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAtMs: number;
}

interface LampStore {
  config: LampConfig | null; // 저장본 (null = 아직 설정 없음)
  draft: LampConfig; // 편집본
  messages: ChatMessage[];
  proposal: LampConfig | null;
  proposalQuote?: string;
  tutorial: TutorialState;
  updateDraft(patch: (c: LampConfig) => LampConfig): void;
  saveDraft(): void;
  discardDraft(): void;
  setConfig(next: LampConfig): void;
  resetConfig(): void;
  addMessage(m: Omit<ChatMessage, 'id' | 'createdAtMs'>): ChatMessage;
  setProposal(c: LampConfig | null, quote?: string): void;
  acceptProposal(): void;
  clearChat(): void;
  startTutorial(): void;
  dismissTutorial(): void;
  restartTutorial(): void;
  markSimulateVisited(): void;
  markApplied(): void;
}

interface LampConfigHolder {
  config: unknown;
  draft: unknown;
  messages: ChatMessage[];
  proposal: unknown;
  proposalQuote?: string;
  tutorial: unknown;
}

function newId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

/**
 * 스토어 보관소. 브라우저 localStorage가 아니라 페이지 수명 동안만 사는 메모리다(2026-12-12 결정).
 * 화면 사이를 오갈 때는 유지되고, 새로고침·탭 닫기면 설정·대화·튜토리얼이 모두 처음 상태로 돌아간다.
 * 공개 체험(QR 방문자)용 데모라 이전 방문자의 설정이 다음 사람에게 남지 않게 한다.
 * persist 미들웨어는 그대로 두어 SSR 일치용 hydration 흐름(StoreHydrator, useHydrated)이 유지된다.
 */
export const lampStorage: StateStorage & { clear: () => void } = (() => {
  const data = new Map<string, string>();
  return {
    getItem: (name) => data.get(name) ?? null,
    setItem: (name, value) => {
      data.set(name, value);
    },
    removeItem: (name) => {
      data.delete(name);
    },
    clear: () => data.clear(),
  };
})();

export const useLampStore = create<LampStore>()(
  persist(
    (set, get) => ({
      config: null,
      draft: EMPTY_DRAFT,
      messages: [],
      proposal: null,
      tutorial: INITIAL_TUTORIAL,
      updateDraft: (patch) => set((s) => ({ draft: patch(s.draft) })),
      saveDraft: () =>
        set((s) => (LampConfigSchema.safeParse(s.draft).success ? { config: s.draft } : {})),
      discardDraft: () => set((s) => ({ draft: s.config ?? EMPTY_DRAFT })),
      setConfig: (next) => set({ config: next, draft: next }),
      resetConfig: () => set({ config: null, draft: EMPTY_DRAFT }),
      addMessage: (m) => {
        const msg: ChatMessage = { ...m, id: newId(), createdAtMs: Date.now() };
        set((s) => ({ messages: [...s.messages, msg] }));
        return msg;
      },
      setProposal: (c, quote) => set({ proposal: c, proposalQuote: quote }),
      acceptProposal: () => {
        const p = get().proposal;
        if (!p) return;
        set({ config: p, draft: p, proposal: null, proposalQuote: undefined });
      },
      clearChat: () => set({ messages: [], proposal: null, proposalQuote: undefined }),
      startTutorial: () => set((s) => ({ tutorial: { ...s.tutorial, started: true } })),
      dismissTutorial: () => set((s) => ({ tutorial: { ...s.tutorial, dismissed: true } })),
      restartTutorial: () => set({ tutorial: INITIAL_TUTORIAL }),
      markSimulateVisited: () =>
        set((s) => ({ tutorial: { ...s.tutorial, simulateVisited: true } })),
      markApplied: () => set((s) => ({ tutorial: { ...s.tutorial, applied: true } })),
    }),
    {
      name: 'lamp-config-v1',
      version: 4,
      skipHydration: true, // rehydrated by <StoreHydrator /> after hydration, so SSR HTML (null config, EMPTY_DRAFT) matches
      storage: createJSONStorage(() => lampStorage),
      partialize: (s) => ({
        config: s.config,
        draft: s.draft,
        messages: s.messages,
        proposal: s.proposal,
        proposalQuote: s.proposalQuote,
        tutorial: s.tutorial,
      }),
      migrate: (persisted, version) => {
        let state = (persisted ?? {}) as Partial<LampConfigHolder>;
        if (version < 2) {
          state = { config: state.config, draft: state.config, messages: [], proposal: null };
        }
        if (version < 3) {
          // An untouched DEFAULT_CONFIG was never chosen by the user: treat it as unconfigured.
          const parsed = LampConfigSchema.safeParse(state.config);
          const keep = parsed.success && !deepEqual(parsed.data, DEFAULT_CONFIG);
          state = {
            ...state,
            config: keep ? parsed.data : null,
            draft: keep ? state.draft : null,
            // Long-time users with a kept config skip the first-run welcome.
            tutorial: keep ? { ...INITIAL_TUTORIAL, dismissed: true } : INITIAL_TUTORIAL,
          };
        }
        if (version < 4) {
          // Chats and proposals made under the old rules (default items auto-filled) must not resurface.
          state = {
            ...state,
            messages: [],
            proposal: null,
            tutorial: { ...parseTutorial(state.tutorial), started: false },
          };
        }
        return state as never;
      },
      // Persisted configs are untrusted: an invalid one falls back to null (draft: EMPTY_DRAFT) instead of breaking /api/plan.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<LampConfigHolder>;
        const config = LampConfigSchema.safeParse(p.config);
        const draft = LampConfigSchema.safeParse(p.draft);
        const proposal = LampConfigSchema.safeParse(p.proposal);
        const savedConfig = config.success ? config.data : null;
        return {
          ...current,
          config: savedConfig,
          draft: draft.success ? draft.data : (savedConfig ?? EMPTY_DRAFT),
          messages: Array.isArray(p.messages) ? p.messages : [],
          proposal: proposal.success ? proposal.data : null,
          proposalQuote:
            proposal.success && typeof p.proposalQuote === 'string' ? p.proposalQuote : undefined,
          tutorial: parseTutorial(p.tutorial),
        };
      },
    },
  ),
);
