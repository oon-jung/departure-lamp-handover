import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { DEFAULT_CONFIG, type LampConfig } from '@lamp/schema';

interface LampStore {
  config: LampConfig;
  setConfig(next: LampConfig): void;
  updateConfig(patch: (c: LampConfig) => LampConfig): void;
  resetConfig(): void;
}

export const useLampStore = create<LampStore>()(
  persist(
    (set) => ({
      config: DEFAULT_CONFIG,
      setConfig: (next) => set({ config: next }),
      updateConfig: (patch) => set((s) => ({ config: patch(s.config) })),
      resetConfig: () => set({ config: DEFAULT_CONFIG }),
    }),
    {
      name: 'lamp-config-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ config: s.config }),
    },
  ),
);
