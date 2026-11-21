// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, LampPlanInputSchema } from '@lamp/schema';
import { createStubProvider, STUB_ASK_ITEMS } from '@/lib/llm/stub';
import { getProvider, ProviderNotConfiguredError } from '@/lib/llm';

const ask = (content: string) =>
  createStubProvider().propose({ messages: [{ role: 'user', content }], currentConfig: null });

describe('stub provider', () => {
  it('puts the mentioned item first and softens intensity', async () => {
    const out = await ask('열쇠를 자주 잊어요, 조용하게');
    const plan = LampPlanInputSchema.parse(out.planInput);
    expect(plan.items.map((i) => i.id)).toEqual(['keys']);
    expect(plan.name).toBe('내 설정');
    expect(Object.values(plan.behaviors).every((b) => b.intensity === 'low')).toBe(true);
    expect(plan.timing.repeatIntervalMs).toBe(8000);
    expect(out.assistantMessage).toContain('직접 다듬기에서 더 바꿀 수 있어요');
  });

  it('puts only the mentioned earbuds on the pad', async () => {
    const out = await ask('나는 에어팟을 자주 두고다녀');
    const plan = LampPlanInputSchema.parse(out.planInput);
    expect(plan.items.map((i) => i.id)).toEqual(['earbuds']);
    expect(plan.items[0]).toMatchObject({ label: '에어팟', oledLabel: 'Earbuds', enabled: true, switchIndex: 0 });
    expect(out.assistantMessage).toContain('에어팟 순서로');
  });

  it('fills up to three pads in mention order', async () => {
    const plan = LampPlanInputSchema.parse((await ask('이어폰이랑 열쇠, 우산')).planInput);
    expect(plan.items.map((i) => i.id)).toEqual(['earbuds', 'keys', 'umbrella']);
    expect(plan.items.map((i) => i.switchIndex)).toEqual([0, 1, 2]);
  });

  it('orders by mention and applies slow interval + high intensity', async () => {
    const plan = LampPlanInputSchema.parse((await ask('우산이랑 지갑, 확실하게 가끔')).planInput);
    expect(plan.items.map((i) => i.id)).toEqual(['umbrella', 'wallet']);
    expect(plan.behaviors.missingItem.intensity).toBe('high');
    expect(plan.timing.repeatIntervalMs).toBe(30000);
  });

  it('asks for items when unconfigured and nothing is mentioned', async () => {
    const out = await ask('안녕');
    expect(out.planInput).toBeNull();
    expect(out.assistantMessage).toBe(STUB_ASK_ITEMS);
  });

  it('keeps the current config when configured and nothing matches, omitting calibration', async () => {
    const out = await createStubProvider().propose({ messages: [{ role: 'user', content: '안녕' }], currentConfig: DEFAULT_CONFIG });
    expect(out.planInput).not.toHaveProperty('calibration');
    expect(LampPlanInputSchema.parse(out.planInput).items).toEqual(DEFAULT_CONFIG.items);
  });
});

describe('getProvider', () => {
  it('defaults to stub', () => {
    expect(getProvider({}).id).toBe('stub');
    expect(getProvider({ LLM_PROVIDER: 'stub' }).id).toBe('stub');
  });
  it.each(['claude', 'openai'])('throws for %s without configuration', (id) => {
    expect(() => getProvider({ LLM_PROVIDER: id })).toThrow(ProviderNotConfiguredError);
  });
  it('picks claude when the key is present', () => {
    expect(getProvider({ LLM_PROVIDER: 'claude', ANTHROPIC_API_KEY: 'sk-test' }).id).toBe('claude');
  });
});
