import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { INITIAL_TUTORIAL } from '@/store/useLampStore';
import { TUTORIAL_STEPS, tutorialDone, tutorialVisible } from '@/features/home/lib/tutorialSteps';

const base = { messages: [], config: null, tutorial: INITIAL_TUTORIAL };
const userMsg = { id: '1', role: 'user' as const, content: '에어팟', createdAtMs: 0 };

describe('tutorialSteps', () => {
  it('lists four steps in order', () => {
    expect(TUTORIAL_STEPS.map((s) => s.id)).toEqual(['say', 'accept', 'preview', 'apply']);
  });

  it('nothing done on a fresh store, guide visible', () => {
    expect(tutorialDone(base)).toEqual({ say: false, accept: false, preview: false, apply: false });
    expect(tutorialVisible(base)).toBe(true);
  });

  it('say = user message, accept = config saved, preview/apply = flags', () => {
    const s = {
      messages: [userMsg],
      config: DEFAULT_CONFIG,
      tutorial: { dismissed: false, simulateVisited: true, applied: false },
    };
    expect(tutorialDone(s)).toEqual({ say: true, accept: true, preview: true, apply: false });
  });

  it('hidden when dismissed or when all four are done', () => {
    expect(tutorialVisible({ ...base, tutorial: { ...INITIAL_TUTORIAL, dismissed: true } })).toBe(false);
    expect(
      tutorialVisible({
        messages: [userMsg],
        config: DEFAULT_CONFIG,
        tutorial: { dismissed: false, simulateVisited: true, applied: true },
      }),
    ).toBe(false);
  });
});
