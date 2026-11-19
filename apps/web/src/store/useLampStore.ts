import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { DEFAULT_CONFIG, type LampConfig } from '@lamp/schema';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAtMs: number;
}

interface LampStore {
  config: LampConfig; // 저장본
  draft: LampConfig; // 편집본
  messages: ChatMessage[];
  proposal: LampConfig | null;
  updateDraft(patch: (c: LampConfig) => LampConfig): void;
  saveDraft(): void;
  discardDraft(): void;
  setConfig(next: LampConfig): void;
  resetConfig(): void;
  addMessage(m: Omit<ChatMessage, 'id' | 'createdAtMs'>): ChatMessage;
  setProposal(c: LampConfig | null): void;
  acceptProposal(): void;
  clearChat(): void;
}

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export const useLampStore = create<LampStore>()(
  persist(
    (set, get) => ({
      config: DEFAULT_CONFIG,
      draft: DEFAULT_CONFIG,
      messages: [],
      proposal: null,
      updateDraft: (patch) => set((s) => ({ draft: patch(s.draft) })),
      saveDraft: () => set((s) => ({ config: s.draft })),
      discardDraft: () => set((s) => ({ draft: s.config })),
      setConfig: (next) => set({ config: next, draft: next }),
      resetConfig: () => set({ config: DEFAULT_CONFIG, draft: DEFAULT_CONFIG }),
      addMessage: (m) => {
        const msg: ChatMessage = { ...m, id: newId(), createdAtMs: Date.now() };
        set((s) => ({ messages: [...s.messages, msg] }));
        return msg;
      },
      setProposal: (c) => set({ proposal: c }),
      acceptProposal: () => {
        const p = get().proposal;
        if (!p) return;
        set({ config: p, draft: p, proposal: null });
      },
      clearChat: () => set({ messages: [], proposal: null }),
    }),
    {
      name: 'lamp-config-v1',
      version: 2,
      skipHydration: true, // rehydrated by <StoreHydrator /> after hydration, so SSR HTML (defaults) matches
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        config: s.config,
        draft: s.draft,
        messages: s.messages,
        proposal: s.proposal,
      }),
      migrate: (persisted, version) => {
        if (version < 2) {
          const config = (persisted as { config: LampConfig }).config;
          return { config, draft: config, messages: [], proposal: null };
        }
        return persisted as never;
      },
    },
  ),
);
