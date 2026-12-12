import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { EMPTY_DRAFT, INITIAL_TUTORIAL, lampStorage, useLampStore } from '@/store/useLampStore';
import { selectConfigIssues, selectEnabledItems, selectIsDirty } from '@/store/selectors';

const renamed = { ...DEFAULT_CONFIG, name: '출근용' };
const KEY = 'lamp-config-v1';

describe('useLampStore', () => {
  beforeEach(() => {
    lampStorage.clear();
    localStorage.clear();
    useLampStore.getState().resetConfig();
    useLampStore.getState().clearChat();
    useLampStore.getState().setProposal(null);
    useLampStore.getState().restartTutorial();
  });

  it('starts unconfigured: config null, draft EMPTY_DRAFT, not dirty', () => {
    const s = useLampStore.getState();
    expect(s.config).toBeNull();
    expect(s.draft).toEqual(EMPTY_DRAFT);
    expect(s.draft.items).toEqual([]);
    expect(selectIsDirty(s)).toBe(false);
  });

  it('updateDraft leaves config untouched and marks dirty', () => {
    useLampStore.getState().setConfig(DEFAULT_CONFIG);
    useLampStore.getState().updateDraft((c) => ({ ...c, name: '출근용' }));
    const s = useLampStore.getState();
    expect(s.draft.name).toBe('출근용');
    expect(s.config).toEqual(DEFAULT_CONFIG);
    expect(selectIsDirty(s)).toBe(true);
  });

  it('updateDraft on an unconfigured store marks dirty vs EMPTY_DRAFT', () => {
    useLampStore.getState().updateDraft((c) => ({ ...c, name: '출근용' }));
    expect(selectIsDirty(useLampStore.getState())).toBe(true);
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

  it('saveDraft copies a renamed draft to config and persists it', () => {
    useLampStore.getState().setConfig(DEFAULT_CONFIG);
    useLampStore.getState().updateDraft((c) => ({ ...c, name: '출근용' }));
    useLampStore.getState().saveDraft();
    const s = useLampStore.getState();
    expect(s.config?.name).toBe('출근용');
    expect(selectIsDirty(s)).toBe(false);
    expect(JSON.parse(lampStorage.getItem(KEY) as string).state.config.name).toBe('출근용');
  });

  it('discardDraft restores draft from config', () => {
    useLampStore.getState().setConfig(DEFAULT_CONFIG);
    useLampStore.getState().updateDraft((c) => ({ ...c, name: '출근용' }));
    useLampStore.getState().discardDraft();
    expect(useLampStore.getState().draft).toEqual(DEFAULT_CONFIG);
    expect(selectIsDirty(useLampStore.getState())).toBe(false);
  });

  it('discardDraft returns to EMPTY_DRAFT when unconfigured', () => {
    useLampStore.getState().updateDraft((c) => ({ ...c, name: 'x' }));
    useLampStore.getState().discardDraft();
    expect(useLampStore.getState().draft).toEqual(EMPTY_DRAFT);
  });

  it('setConfig sets both copies and resetConfig returns to unconfigured', () => {
    useLampStore.getState().setConfig(renamed);
    expect(useLampStore.getState().draft.name).toBe('출근용');
    useLampStore.getState().resetConfig();
    expect(useLampStore.getState().config).toBeNull();
    expect(useLampStore.getState().draft).toEqual(EMPTY_DRAFT);
  });

  it('acceptProposal applies the proposal and clears it', () => {
    useLampStore.getState().setProposal(renamed);
    useLampStore.getState().acceptProposal();
    const s = useLampStore.getState();
    expect(s.config?.name).toBe('출근용');
    expect(s.draft.name).toBe('출근용');
    expect(s.proposal).toBeNull();
  });

  it('addMessage fills id and createdAtMs and persists', () => {
    const m = useLampStore.getState().addMessage({ role: 'user', content: '안녕' });
    expect(m.id).toBeTruthy();
    expect(m.createdAtMs).toBeGreaterThan(0);
    const raw = JSON.parse(lampStorage.getItem(KEY) as string);
    expect(raw.state.messages[0].content).toBe('안녕');
    useLampStore.getState().clearChat();
    expect(useLampStore.getState().messages).toEqual([]);
  });

  it('tutorial flags persist and restart clears them', () => {
    const s = useLampStore.getState();
    s.markSimulateVisited();
    s.markApplied();
    s.dismissTutorial();
    s.startTutorial();
    expect(useLampStore.getState().tutorial).toEqual({
      started: true,
      dismissed: true,
      simulateVisited: true,
      applied: true,
    });
    expect(JSON.parse(lampStorage.getItem(KEY) as string).state.tutorial.applied).toBe(true);
    useLampStore.getState().restartTutorial();
    expect(useLampStore.getState().tutorial).toEqual(INITIAL_TUTORIAL);
  });

  it('ignores an old lamp-config-v1 entry in localStorage: a reload starts from scratch', async () => {
    const stale = JSON.stringify({ state: { config: renamed, draft: renamed }, version: 4 });
    localStorage.setItem(KEY, stale);
    await useLampStore.persist.rehydrate();
    expect(useLampStore.getState().config).toBeNull();
    expect(useLampStore.getState().draft).toEqual(EMPTY_DRAFT);
    // 새 상태는 메모리 보관소에만 쓰이고 localStorage는 건드리지 않는다.
    useLampStore.getState().setConfig({ ...renamed, name: '저녁용' });
    expect(lampStorage.getItem(KEY)).toContain('저녁용');
    expect(localStorage.getItem(KEY)).toBe(stale);
  });

  it('migrates a v1 stored state with a changed config: kept, draft === config', async () => {
    lampStorage.setItem(KEY, JSON.stringify({ state: { config: renamed }, version: 1 }));
    await useLampStore.persist.rehydrate();
    const s = useLampStore.getState();
    expect(s.config?.name).toBe('출근용');
    expect(s.draft).toEqual(s.config);
    expect(s.messages).toEqual([]);
    expect(s.proposal).toBeNull();
    expect(s.tutorial).toEqual({ ...INITIAL_TUTORIAL, dismissed: true });
  });

  it('migrates a v2 store: a changed config is kept', async () => {
    lampStorage.setItem(
      KEY,
      JSON.stringify({
        state: { config: renamed, draft: renamed, messages: [], proposal: null },
        version: 2,
      }),
    );
    await useLampStore.persist.rehydrate();
    const s = useLampStore.getState();
    expect(s.config).toEqual(renamed);
    expect(s.draft).toEqual(renamed);
    expect(s.tutorial).toEqual({ ...INITIAL_TUTORIAL, dismissed: true });
  });

  it('migrates a v2 store: an untouched DEFAULT_CONFIG becomes null with EMPTY_DRAFT', async () => {
    lampStorage.setItem(
      KEY,
      JSON.stringify({
        state: { config: DEFAULT_CONFIG, draft: DEFAULT_CONFIG, messages: [], proposal: null },
        version: 2,
      }),
    );
    await useLampStore.persist.rehydrate();
    const s = useLampStore.getState();
    expect(s.config).toBeNull();
    expect(s.draft).toEqual(EMPTY_DRAFT);
    expect(s.tutorial).toEqual(INITIAL_TUTORIAL);
  });

  it('merge: invalid persisted config -> null, tutorial of wrong shape -> INITIAL_TUTORIAL', async () => {
    lampStorage.setItem(
      KEY,
      JSON.stringify({
        state: {
          config: { bogus: 1 },
          draft: { bogus: 1 },
          messages: [],
          proposal: null,
          tutorial: 'x',
        },
        version: 3,
      }),
    );
    await useLampStore.persist.rehydrate();
    const s = useLampStore.getState();
    expect(s.config).toBeNull();
    expect(s.draft).toEqual(EMPTY_DRAFT);
    expect(s.tutorial).toEqual(INITIAL_TUTORIAL);
  });

  it('merge: a valid v4 tutorial and config are restored; a missing started flag reads as false', async () => {
    const tutorial = { dismissed: true, simulateVisited: false, applied: true };
    lampStorage.setItem(
      KEY,
      JSON.stringify({
        state: { config: renamed, draft: renamed, messages: [], proposal: null, tutorial },
        version: 4,
      }),
    );
    await useLampStore.persist.rehydrate();
    const s = useLampStore.getState();
    expect(s.config).toEqual(renamed);
    expect(s.tutorial).toEqual({ ...tutorial, started: false });
  });

  it('migrates a v3 store: stale chat and proposal are dropped, config kept, welcome popup re-armed', async () => {
    const staleProposal = { ...DEFAULT_CONFIG, name: '옛 추천' };
    const tutorial = { started: true, dismissed: false, simulateVisited: true, applied: false };
    lampStorage.setItem(
      KEY,
      JSON.stringify({
        state: {
          config: renamed,
          draft: renamed,
          messages: [{ id: '1', role: 'user', content: '에어팟', createdAtMs: 0 }],
          proposal: staleProposal,
          tutorial,
        },
        version: 3,
      }),
    );
    await useLampStore.persist.rehydrate();
    const s = useLampStore.getState();
    expect(s.config).toEqual(renamed);
    expect(s.messages).toEqual([]);
    expect(s.proposal).toBeNull();
    expect(s.tutorial).toEqual({ ...tutorial, started: false });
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
