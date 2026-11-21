// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, LampPlanInputSchema } from '@lamp/schema';
import { createOpenAiCompatProvider, GEMINI_BASE_URL, GEMINI_DEFAULT_MODEL, GEMINI_FALLBACK_MODELS, OLLAMA_DEFAULT_MODEL } from '@/lib/llm/openaiCompat';
import { PLAN_TOOL_NAME, SYSTEM_PROMPT } from '@/lib/llm/planTool';
import { getProvider, ProviderNotConfiguredError } from '@/lib/llm';

const { calibration, ...plan } = DEFAULT_CONFIG;
void calibration;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const toolReply = (args: unknown, content: string | null = null, finish = 'tool_calls') =>
  json(200, { choices: [{ finish_reason: finish, message: { role: 'assistant', content, tool_calls: [{ id: 'c1', type: 'function', function: { name: PLAN_TOOL_NAME, arguments: typeof args === 'string' ? args : JSON.stringify(args) } }] } }] });
const textReply = (content: string, finish = 'stop') => json(200, { choices: [{ finish_reason: finish, message: { role: 'assistant', content } }] });
const mk = (responses: Response[], extra = {}) => {
  const fetchMock = vi.fn(); responses.forEach((r) => fetchMock.mockResolvedValueOnce(r));
  return { fetchMock, provider: createOpenAiCompatProvider({ id: 'gemini', baseUrl: GEMINI_BASE_URL, apiKey: 'g-key', model: GEMINI_DEFAULT_MODEL, fallbackModels: ['alt-model'], fetch: fetchMock as unknown as typeof fetch, ...extra }) };
};
const input = { messages: [{ role: 'user' as const, content: '나는 에어팟을 자주 두고다녀' }], currentConfig: null };

describe('openai-compatible provider', () => {
  it('posts chat/completions with bearer key, model, system prompt, tool and current config', async () => {
    const { fetchMock, provider } = mk([toolReply(plan)]);
    await provider.propose({ ...input, currentConfig: DEFAULT_CONFIG });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${GEMINI_BASE_URL}/chat/completions`);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer g-key');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe(GEMINI_DEFAULT_MODEL);
    expect(body.messages[0]).toEqual({ role: 'system', content: SYSTEM_PROMPT });
    expect(body.messages[1].role).toBe('user');
    expect(body.messages[1].content).toContain('현재 설정(JSON):');
    expect(body.messages[1].content).not.toContain('calibration');
    expect(body.messages[1].content).toContain('나는 에어팟을 자주 두고다녀');
    expect(body.tools[0].function.name).toBe(PLAN_TOOL_NAME);
    expect(JSON.stringify(body.tools[0].function.parameters)).not.toContain('$ref');
    expect(body.tool_choice).toBe('auto');
  });
  it('tells the model there is no current config when null', async () => {
    const { fetchMock, provider } = mk([toolReply(plan)]);
    await provider.propose(input);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.messages[1].content).toContain('현재 설정: 없음');
    expect(body.messages[1].content).not.toContain('지갑');
  });
  it('returns tool arguments as planInput and text as assistantMessage', async () => {
    const { provider } = mk([toolReply({ ...plan, name: '에어팟 우선' }, '에어팟을 먼저 챙기도록 바꿨어요.')]);
    const out = await provider.propose(input);
    expect(out.assistantMessage).toBe('에어팟을 먼저 챙기도록 바꿨어요.');
    expect(LampPlanInputSchema.parse(out.planInput).name).toBe('에어팟 우선');
  });
  it('uses the default message when the tool call has no text', async () => {
    const out = await mk([toolReply(plan)]).provider.propose(input);
    expect(out.assistantMessage).toBe('추천 설정을 만들었어요. 확인 후 적용해 주세요.');
  });
  it('returns null planInput for a text-only reply', async () => {
    const out = await mk([textReply('어떤 물건을 자주 잊으시나요?')]).provider.propose(input);
    expect(out).toEqual({ assistantMessage: '어떤 물건을 자주 잊으시나요?', planInput: null });
  });
  it('malformed tool arguments → null planInput with a notice', async () => {
    const out = await mk([toolReply('{not json')]).provider.propose(input);
    expect(out.planInput).toBeNull();
    expect(out.assistantMessage).toContain('다시');
  });
  it('content_filter → refusal notice', async () => {
    const out = await mk([textReply('', 'content_filter')]).provider.propose(input);
    expect(out.planInput).toBeNull();
    expect(out.assistantMessage).toContain('도와드리기 어려워요');
  });
  it('falls back to the next model on 503', async () => {
    const { fetchMock, provider } = mk([json(503, { error: { message: 'busy' } }), toolReply(plan)]);
    const out = await provider.propose(input);
    expect(out.planInput).not.toBeNull();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body as string).model).toBe('alt-model');
  });
  it('throws after all models fail without leaking the key', async () => {
    const { provider } = mk([json(503, {}), json(429, {})]);
    const err = await provider.propose(input).then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(String(err)).toMatch(/gemini/);
    expect(String(err)).not.toContain('g-key');
  });
  it('falls back on network errors and on empty choices', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('ECONNRESET')).mockResolvedValueOnce(json(200, { choices: [] })).mockResolvedValueOnce(toolReply(plan));
    const provider = createOpenAiCompatProvider({ id: 'gemini', baseUrl: GEMINI_BASE_URL, apiKey: 'g-key', model: 'm1', fallbackModels: ['m2', 'm3'], fetch: fetchMock as unknown as typeof fetch });
    expect((await provider.propose(input)).planInput).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it('timeout covers a stalled body read and aborts the signal', async () => {
    const stalled = new Response(new ReadableStream({ start() {} }), { status: 200 });
    const fetchMock = vi.fn().mockResolvedValueOnce(stalled);
    const provider = createOpenAiCompatProvider({ id: 'gemini', baseUrl: GEMINI_BASE_URL, apiKey: 'g-key', model: 'm1', timeoutMs: 15, fetch: fetchMock as unknown as typeof fetch });
    const t0 = Date.now();
    await expect(provider.propose(input)).rejects.toThrow(/gemini/);
    expect(Date.now() - t0).toBeLessThan(500);
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true);
  });
  it('stalled body falls back to the next model', async () => {
    const stalled = new Response(new ReadableStream({ start() {} }), { status: 200 });
    const { fetchMock, provider } = mk([stalled, toolReply(plan)], { timeoutMs: 15 });
    expect((await provider.propose(input)).planInput).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('clears the timer after a normal call', async () => {
    vi.useFakeTimers();
    try {
      const { provider } = mk([toolReply(plan)]);
      await provider.propose(input);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
  it('malformed 200 JSON throws immediately without fallback', async () => {
    const { fetchMock, provider } = mk([new Response('{oops', { status: 200 }), toolReply(plan)]);
    await expect(provider.propose(input)).rejects.toThrow(/invalid JSON response \(status 200\)/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('does not leak the key from a network error message', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('connect failed Bearer g-key'));
    const provider = createOpenAiCompatProvider({ id: 'gemini', baseUrl: GEMINI_BASE_URL, apiKey: 'g-key', model: 'm1', fallbackModels: ['m2'], fetch: fetchMock as unknown as typeof fetch });
    const err = await provider.propose(input).then(() => null, (e: unknown) => e);
    expect(String(err)).toMatch(/gemini/);
    expect(String(err)).not.toContain('g-key');
  });
  it('tries models in order and sends no temperature', async () => {
    const { fetchMock, provider } = mk([json(503, {}), toolReply(plan)]);
    await provider.propose(input);
    const bodies = fetchMock.mock.calls.map((c) => JSON.parse(c[1].body as string));
    expect(bodies[0].model).toBe(GEMINI_DEFAULT_MODEL);
    expect(bodies[1].model).toBe('alt-model');
    expect(bodies[0]).not.toHaveProperty('temperature');
  });
  it('gemini preset constants and LLM_MODEL override', () => {
    expect(GEMINI_DEFAULT_MODEL).toBe('gemini-3.1-flash-lite');
    expect(GEMINI_FALLBACK_MODELS).toEqual(['gemini-3-flash-preview']);
    expect(getProvider({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'k', LLM_MODEL: 'x' }).id).toBe('gemini');
  });
  it('first user turn carries config, later turns do not', async () => {
    const { fetchMock, provider } = mk([toolReply(plan)]);
    await provider.propose({
      messages: [
        { role: 'user', content: '첫 말' },
        { role: 'assistant', content: '답' },
        { role: 'user', content: '둘째 말' },
      ],
      currentConfig: DEFAULT_CONFIG,
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.messages[1].content).toContain('현재 설정(JSON):');
    expect(body.messages[3]).toEqual({ role: 'user', content: '둘째 말' });
  });
  it('does not fall back on 400', async () => {
    const { fetchMock, provider } = mk([json(400, { error: { message: 'bad schema' } }), toolReply(plan)]);
    await expect(provider.propose(input)).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('strips think tags', async () => {
    const { provider } = mk([textReply('<think>생각 중…</think>\n어떤 물건을 자주 잊으시나요?')], { stripThinkTags: true });
    expect((await provider.propose(input)).assistantMessage).toBe('어떤 물건을 자주 잊으시나요?');
  });
  it('appends validationFeedback as a final user turn', async () => {
    const { fetchMock, provider } = mk([toolReply(plan)]);
    await provider.propose({ ...input, validationFeedback: 'items: 최대 3개' });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.messages.at(-1).role).toBe('user');
    expect(body.messages.at(-1).content).toContain('items: 최대 3개');
  });
  it('omits Authorization without a key (ollama)', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(toolReply(plan));
    await createOpenAiCompatProvider({ id: 'ollama', baseUrl: 'http://localhost:11434/v1', model: OLLAMA_DEFAULT_MODEL, fetch: fetchMock as unknown as typeof fetch }).propose(input);
    expect((fetchMock.mock.calls[0][1].headers as Record<string, string>).Authorization).toBeUndefined();
  });
  it('getProvider presets', () => {
    expect(() => getProvider({ LLM_PROVIDER: 'gemini' })).toThrow(ProviderNotConfiguredError);
    expect(getProvider({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'k' }).id).toBe('gemini');
    expect(getProvider({ LLM_PROVIDER: 'ollama' }).id).toBe('ollama');
  });
});
