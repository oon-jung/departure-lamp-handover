import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { useLampStore } from '@/store/useLampStore';

describe('useLampStore', () => {
  beforeEach(() => {
    localStorage.clear();
    useLampStore.getState().resetConfig();
  });

  it('starts with DEFAULT_CONFIG', () => {
    expect(useLampStore.getState().config).toEqual(DEFAULT_CONFIG);
  });

  it('persists updateConfig to localStorage', () => {
    useLampStore.getState().updateConfig((c) => ({ ...c, name: '출근용' }));
    expect(useLampStore.getState().config.name).toBe('출근용');
    const raw = localStorage.getItem('lamp-config-v1');
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string).state.config.name).toBe('출근용');
  });

  it('resetConfig restores default', () => {
    useLampStore.getState().setConfig({ ...DEFAULT_CONFIG, name: '다른 이름' });
    useLampStore.getState().resetConfig();
    expect(useLampStore.getState().config).toEqual(DEFAULT_CONFIG);
  });
});
