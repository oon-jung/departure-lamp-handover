import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { INITIAL_TUTORIAL } from '@/store/useLampStore';
import {
  TUTORIAL_STEPS,
  currentTutorialStep,
  tutorialDone,
  tutorialVisible,
} from '@/features/tutorial/lib/tutorialSteps';

const base = { config: null, proposal: null, tutorial: INITIAL_TUTORIAL };

describe('tutorialSteps', () => {
  it('lists four steps in order, each with an instruction and a page', () => {
    expect(TUTORIAL_STEPS.map((s) => s.id)).toEqual(['say', 'accept', 'preview', 'apply']);
    for (const s of TUTORIAL_STEPS) {
      expect(s.instruction.length).toBeGreaterThan(0);
      expect(s.href.startsWith('/')).toBe(true);
    }
  });

  it('nothing done on a fresh store: first step current, coach visible', () => {
    expect(tutorialDone(base)).toEqual({ say: false, accept: false, preview: false, apply: false });
    expect(currentTutorialStep(base)?.id).toBe('say');
    expect(tutorialVisible(base)).toBe(true);
  });

  it('say needs a proposal (typing alone is not enough); accept needs a saved config', () => {
    expect(tutorialDone({ ...base, proposal: DEFAULT_CONFIG }).say).toBe(true);
    expect(tutorialDone({ ...base, proposal: DEFAULT_CONFIG }).accept).toBe(false);
    expect(currentTutorialStep({ ...base, proposal: DEFAULT_CONFIG })?.id).toBe('accept');
    const saved = { ...base, config: DEFAULT_CONFIG };
    expect(tutorialDone(saved)).toMatchObject({ say: true, accept: true, preview: false });
    expect(currentTutorialStep(saved)?.id).toBe('preview');
  });

  it('preview/apply come from the persisted flags; all done -> no current step', () => {
    const s = {
      config: DEFAULT_CONFIG,
      proposal: null,
      tutorial: { ...INITIAL_TUTORIAL, started: true, simulateVisited: true, applied: true },
    };
    expect(tutorialDone(s)).toEqual({ say: true, accept: true, preview: true, apply: true });
    expect(currentTutorialStep(s)).toBeNull();
    expect(tutorialVisible(s)).toBe(true);
  });

  it('hidden only when dismissed', () => {
    expect(tutorialVisible({ ...base, tutorial: { ...INITIAL_TUTORIAL, dismissed: true } })).toBe(false);
  });
});
