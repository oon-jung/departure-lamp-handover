import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { useLampStore } from '@/store/useLampStore';
import { selectConfigIssues, selectEnabledItems, selectIsDirty } from '@/store/selectors';

const renamed = { ...DEFAULT_CONFIG, name: '출근용' };

describe('useLampStore', () => {
  beforeEach(() => {
    localStorage.clear();
    useLampStore.getState().resetConfig();
    useLampStore.getState().clearChat();
    useLampStore.getState().setProposal(null);
  });

  it('starts with DEFAULT_CONFIG in both config and draft', () => {
    expect(useLampStore.getState().config).toEqual(DEFAULT_CONFIG);
    expect(useLampStore.getState().draft).toEqual(DEFAULT_CONFIG);
    expect(selectIsDirty(useLampStore.getState())).toBe(false);
  });

  it('updateDraft leaves config untouched and marks dirty', () => {
    useLampStore.getState().updateDraft((c) => ({ ...c, name: '출근용' }));
    const s = useLampStore.getState();
    expect(s.draft.name).toBe('출근용');
    expect(s.config).toEqual(DEFAULT_CONFIG);
    expect(selectIsDirty(s)).toBe(true);
  });

  it('saveDraft copies draft to config', () => {
    useLampStore.getState().updateDraft((c) => ({ ...c, name: '출근용' }));
    useLampStore.getState().saveDraft();
    const s = useLampStore.getState();
    expect(s.config.name).toBe('출근용');
    expect(selectIsDirty(s)).toBe(false);
    expect(JSON.parse(localStorage.getItem('lamp-config-v1') as string).state.config.name).toBe('출근용');
  });

  it('discardDraft restores draft from config', () => {
    useLampStore.getState().updateDraft((c) => ({ ...c, name: '출근용' }));
    useLampStore.getState().discardDraft();
    expect(useLampStore.getState().draft).toEqual(DEFAULT_CONFIG);
    expect(selectIsDirty(useLampStore.getState())).toBe(false);
  });

  it('setConfig and resetConfig set both copies', () => {
    useLampStore.getState().setConfig(renamed);
    expect(useLampStore.getState().draft.name).toBe('출근용');
    useLampStore.getState().resetConfig();
    expect(useLampStore.getState().config).toEqual(DEFAULT_CONFIG);
    expect(useLampStore.getState().draft).toEqual(DEFAULT_CONFIG);
  });

  it('acceptProposal applies the proposal and clears it', () => {
    useLampStore.getState().setProposal(renamed);
    useLampStore.getState().acceptProposal();
    const s = useLampStore.getState();
    expect(s.config.name).toBe('출근용');
    expect(s.draft.name).toBe('출근용');
    expect(s.proposal).toBeNull();
  });

  it('addMessage fills id and createdAtMs and persists', () => {
    const m = useLampStore.getState().addMessage({ role: 'user', content: '안녕' });
    expect(m.id).toBeTruthy();
    expect(m.createdAtMs).toBeGreaterThan(0);
    const raw = JSON.parse(localStorage.getItem('lamp-config-v1') as string);
    expect(raw.state.messages[0].content).toBe('안녕');
    useLampStore.getState().clearChat();
    expect(useLampStore.getState().messages).toEqual([]);
  });

  it('migrates a v1 stored state to v2 with draft === config', async () => {
    localStorage.setItem(
      'lamp-config-v1',
      JSON.stringify({ state: { config: renamed }, version: 1 }),
    );
    await useLampStore.persist.rehydrate();
    const s = useLampStore.getState();
    expect(s.config.name).toBe('출근용');
    expect(s.draft).toEqual(s.config);
    expect(s.messages).toEqual([]);
    expect(s.proposal).toBeNull();
  });
});

describe('selectors', () => {
  it('selectConfigIssues returns [] for a valid config and issues for a bad oledLabel', () => {
    expect(selectConfigIssues(DEFAULT_CONFIG)).toEqual([]);
    const bad = {
      ...DEFAULT_CONFIG,
      items: DEFAULT_CONFIG.items.map((it, i) => (i === 0 ? { ...it, oledLabel: '열쇠' } : it)),
    };
    expect(selectConfigIssues(bad).length).toBeGreaterThanOrEqual(1);
  });

  it('selectEnabledItems keeps order and drops disabled', () => {
    const cfg = {
      ...DEFAULT_CONFIG,
      items: DEFAULT_CONFIG.items.map((it, i) => (i === 1 ? { ...it, enabled: false } : it)),
    };
    expect(selectEnabledItems(cfg).map((i) => i.id)).toEqual(
      DEFAULT_CONFIG.items.filter((_, i) => i !== 1).map((i) => i.id),
    );
  });
});
