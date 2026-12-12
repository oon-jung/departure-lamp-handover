import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, LampPlanInputSchema } from '@lamp/schema';
import { runPlan, FALLBACK_MESSAGE, FALLBACK_MESSAGE_EMPTY } from '@/lib/plan/pipeline';
import type { PlanProvider, ProviderOutput } from '@/lib/llm/types';

const good = LampPlanInputSchema.parse(DEFAULT_CONFIG);
const bad = { ...good, items: [{ ...good.items[0], oledLabel: '지갑' }, ...good.items.slice(1)] };
const currentConfig = {
  ...DEFAULT_CONFIG,
  calibration: { ...DEFAULT_CONFIG.calibration, pan: { ...DEFAULT_CONFIG.calibration.pan, user: 45 } },
};
const req = { messages: [{ role: 'user' as const, content: 'x' }], currentConfig };

const fake = (...outs: ProviderOutput[]) => {
  const propose = vi.fn();
  outs.forEach((o) => propose.mockResolvedValueOnce(o));
  return { provider: { id: 'fake', propose } as PlanProvider, propose };
};

describe('runPlan', () => {
  it('merges a valid plan and preserves calibration', async () => {
    const { provider } = fake({ assistantMessage: 'ok', planInput: good });
    const res = await runPlan(provider, req);
    expect(res.configChanged).toBe(true);
    expect(res.config?.calibration).toEqual(currentConfig.calibration);
  });

  it('retries once with validationFeedback naming the issue path', async () => {
    const { provider, propose } = fake(
      { assistantMessage: 'a', planInput: bad },
      { assistantMessage: 'b', planInput: good },
    );
    const res = await runPlan(provider, req);
    expect(propose).toHaveBeenCalledTimes(2);
    expect(propose.mock.calls[0][0].validationFeedback).toBeUndefined();
    expect(propose.mock.calls[1][0].validationFeedback).toContain('items.0.oledLabel');
    expect(res.assistantMessage).toBe('b');
  });

  it('falls back after two violations', async () => {
    const { provider, propose } = fake(
      { assistantMessage: 'a', planInput: bad },
      { assistantMessage: 'b', planInput: bad },
    );
    const res = await runPlan(provider, req);
    expect(propose).toHaveBeenCalledTimes(2);
    expect(res.assistantMessage).toBe(FALLBACK_MESSAGE);
    expect(res.configChanged).toBe(false);
    expect(res.config).toBeNull();
  });

  it('returns no config when planInput is null', async () => {
    const { provider, propose } = fake({ assistantMessage: 'hi', planInput: null });
    expect(await runPlan(provider, req)).toEqual({ assistantMessage: 'hi', config: null, configChanged: false });
    expect(propose).toHaveBeenCalledTimes(1);
  });

  it('does not fall back to defaults when unconfigured', async () => {
    const { provider } = fake({ assistantMessage: 'a', planInput: bad }, { assistantMessage: 'b', planInput: bad });
    const res = await runPlan(provider, { ...req, currentConfig: null });
    expect(res).toEqual({ assistantMessage: FALLBACK_MESSAGE_EMPTY, config: null, configChanged: false });
  });
});


it('explains the actual renamed item and save action when the model supplies no explanation', async () => {
  const renamed = { ...good, items: good.items.map(item => item.id === 'keys' ? { ...item, label: '차키', oledLabel: 'CarKeys' } : item) };
  const { provider } = fake({ assistantMessage: '', planInput: renamed });
  const result = await runPlan(provider, req);
  expect(result.assistantMessage).toContain('열쇠 → 차키');
  expect(result.assistantMessage).toContain('이 설정 적용');
  expect(result.assistantMessage).not.toContain('OLED');
  expect(result.config?.items[1].label).toBe('차키');
});

it('shows the requested item order for a first setup without a model explanation', async () => {
  const { provider } = fake({ assistantMessage: '', planInput: good });
  const result = await runPlan(provider, { ...req, currentConfig: null });
  expect(result.assistantMessage).toContain('지갑 → 열쇠 → 우산');
  expect(result.assistantMessage).toContain('이 설정 적용');
});
