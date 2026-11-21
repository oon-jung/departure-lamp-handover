// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, LampPlanInputSchema } from '@lamp/schema';
import { createClaudeProvider, PLAN_TOOL_NAME, CLAUDE_DEFAULT_MODEL } from '@/lib/llm/claude';
import { loadPlanToolSchema, SYSTEM_PROMPT } from '@/lib/llm/claudePrompt';
import { getProvider, ProviderNotConfiguredError } from '@/lib/llm';

const { calibration, ...planFromDefault } = DEFAULT_CONFIG;
void calibration;
const toolUseResponse = (input: unknown, text = '열쇠를 먼저 챙기도록 바꿨어요.') => ({
  stop_reason: 'tool_use',
  content: [
    { type: 'text', text },
    { type: 'tool_use', id: 'tu_1', name: PLAN_TOOL_NAME, input },
  ],
});
const client = (response: unknown) => {
  const create = vi.fn().mockResolvedValue(response);
  return { client: { beta: { messages: { create } } }, create };
};
const env = { ANTHROPIC_API_KEY: 'sk-test', LLM_PROVIDER: 'claude' };

describe('claude provider', () => {
  it('tool schema is an object schema without $ref and without calibration', () => {
    const schema = loadPlanToolSchema();
    expect(schema.type).toBe('object');
    expect(JSON.stringify(schema)).not.toContain('$ref');
    expect(Object.keys(schema.properties as object)).not.toContain('calibration');
  });

  it('sends system prompt, tool, model and the conversation', async () => {
    const { client: c, create } = client(toolUseResponse(planFromDefault));
    const provider = createClaudeProvider({ client: c, env });
    expect(provider.id).toBe('claude');
    await provider.propose({
      messages: [{ role: 'user', content: '열쇠를 자주 잊어요' }, { role: 'assistant', content: '네' }, { role: 'user', content: '조용하게' }],
      currentConfig: DEFAULT_CONFIG,
    });
    const params = create.mock.calls[0][0];
    expect(params.model).toBe(CLAUDE_DEFAULT_MODEL);
    expect(params.system[0].text).toBe(SYSTEM_PROMPT);
    expect(params.tools[0].name).toBe(PLAN_TOOL_NAME);
    expect(params.tool_choice).toEqual({ type: 'auto' });
    expect(params.messages.map((m: { role: string }) => m.role)).toEqual(['user', 'assistant', 'user']);
    // current config travels in the first user turn so the model edits instead of inventing
    const configText: string = params.messages[0].content[0].text;
    expect(configText.startsWith('현재 설정(JSON):\n')).toBe(true);
    expect(configText).toContain('"repeatIntervalMs":15000');
    expect(configText).not.toContain('calibration');
    expect(params.messages[0].content[1].text).toBe('열쇠를 자주 잊어요');
    expect(params.fallbacks).toBe('default');
    expect(params.betas).toContain('server-side-fallback-2026-07-01');
  });

  it('tells the model there is no current config when null', async () => {
    const { client: c, create } = client(toolUseResponse(planFromDefault));
    await createClaudeProvider({ client: c, env }).propose({ messages: [{ role: 'user', content: '에어팟' }], currentConfig: null });
    const text: string = create.mock.calls[0][0].messages[0].content[0].text;
    expect(text).toContain('현재 설정: 없음');
    expect(text).not.toContain('지갑');
  });

  it('returns the tool input as planInput and the text as assistantMessage', async () => {
    const plan = { ...planFromDefault, timing: { ...planFromDefault.timing, repeatIntervalMs: 8000 } };
    const { client: c } = client(toolUseResponse(plan));
    const out = await createClaudeProvider({ client: c, env }).propose({ messages: [{ role: 'user', content: '자주' }], currentConfig: null });
    expect(out.assistantMessage).toBe('열쇠를 먼저 챙기도록 바꿨어요.');
    expect(LampPlanInputSchema.parse(out.planInput).timing.repeatIntervalMs).toBe(8000);
  });

  it('returns null planInput when no tool call', async () => {
    const { client: c } = client({ stop_reason: 'end_turn', content: [{ type: 'text', text: '어떤 물건을 자주 잊으시나요?' }] });
    const out = await createClaudeProvider({ client: c, env }).propose({ messages: [{ role: 'user', content: '안녕' }], currentConfig: null });
    expect(out).toEqual({ assistantMessage: '어떤 물건을 자주 잊으시나요?', planInput: null });
  });

  it('maps refusal to a Korean notice', async () => {
    const { client: c } = client({ stop_reason: 'refusal', stop_details: { type: 'refusal', category: null, explanation: '' }, content: [] });
    const out = await createClaudeProvider({ client: c, env }).propose({ messages: [{ role: 'user', content: 'x' }], currentConfig: null });
    expect(out.planInput).toBeNull();
    expect(out.assistantMessage).toContain('도와드리기 어려워요');
  });

  it('uses a default message when the tool call has no text', async () => {
    const { client: c } = client({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't', name: PLAN_TOOL_NAME, input: planFromDefault }] });
    const out = await createClaudeProvider({ client: c, env }).propose({ messages: [{ role: 'user', content: 'x' }], currentConfig: null });
    expect(out.assistantMessage).toBe('추천 설정을 만들었어요. 확인 후 적용해 주세요.');
  });

  it('appends validationFeedback as a user turn asking to call the tool again', async () => {
    const { client: c, create } = client(toolUseResponse(planFromDefault));
    await createClaudeProvider({ client: c, env }).propose({
      messages: [{ role: 'user', content: 'x' }],
      currentConfig: null,
      validationFeedback: 'items: 최대 3개',
    });
    const last = create.mock.calls[0][0].messages.at(-1);
    expect(last.role).toBe('user');
    expect(JSON.stringify(last.content)).toContain('items: 최대 3개');
    expect(JSON.stringify(last.content)).toContain(PLAN_TOOL_NAME);
  });

  it('throws ProviderNotConfiguredError when the key is missing', () => {
    expect(() => createClaudeProvider({ env: { LLM_PROVIDER: 'claude' } })).toThrow(ProviderNotConfiguredError);
  });

  it('propagates SDK errors unchanged', async () => {
    const create = vi.fn().mockRejectedValue(new Error('boom sk-test'));
    const provider = createClaudeProvider({ client: { beta: { messages: { create } } }, env });
    await expect(provider.propose({ messages: [{ role: 'user', content: 'x' }], currentConfig: null })).rejects.toThrow();
    // the adapter re-throws the SDK error as-is; the route logs only err.name (existing behavior)
  });

  it('LLM_MODEL overrides the default model and an explicit model option wins', async () => {
    const a = client(toolUseResponse(planFromDefault));
    await createClaudeProvider({ client: a.client, env: { ...env, LLM_MODEL: 'claude-sonnet-5-5' } }).propose({ messages: [{ role: 'user', content: 'x' }], currentConfig: null });
    expect(a.create.mock.calls[0][0].model).toBe('claude-sonnet-5-5');
    const b = client(toolUseResponse(planFromDefault));
    await createClaudeProvider({ client: b.client, model: 'claude-haiku-5', env: { ...env, LLM_MODEL: 'claude-sonnet-5-5' } }).propose({ messages: [{ role: 'user', content: 'x' }], currentConfig: null });
    expect(b.create.mock.calls[0][0].model).toBe('claude-haiku-5');
  });

  it('getProvider picks claude', () => {
    expect(getProvider(env).id).toBe('claude');
  });

  it('loads the tool schema without the cwd-relative path, and stub never reads it', async () => {
    vi.resetModules();
    const spy = vi.spyOn(process, 'cwd').mockReturnValue('/nonexistent');
    try {
      const mod = await import('@/lib/llm/claudePrompt');
      expect(mod.loadPlanToolSchema().type).toBe('object');
      const llm = await import('@/lib/llm');
      expect(llm.getProvider({ LLM_PROVIDER: 'stub' }).id).toBe('stub');
    } finally {
      spy.mockRestore();
    }
  });
});
