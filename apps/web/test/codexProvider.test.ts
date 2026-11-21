// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, LampPlanInputSchema } from '@lamp/schema';
import { buildOutputSchema, buildPrompt, CODEX_DEFAULT_MODEL, createCodexProvider, parseLastMessage, sanitizeEnv, type CodexRunArgs } from '@/lib/llm/codex';
import { SYSTEM_PROMPT } from '@/lib/llm/planTool';
import { getProvider } from '@/lib/llm';

const { calibration, ...plan } = DEFAULT_CONFIG;
void calibration;
const input = { messages: [{ role: 'user' as const, content: '나는 에어팟을 자주 두고다녀' }], currentConfig: null };

/** 가짜 codex: -o 파일에 주어진 텍스트를 쓰고 종료한다. */
const fakeRunner = (lastMessage: string | null, code = 0) => {
  const calls: (CodexRunArgs & { schema: unknown })[] = [];
  const run = vi.fn(async (args: CodexRunArgs) => {
    const schema = JSON.parse(fs.readFileSync(args.args[args.args.indexOf('--output-schema') + 1], 'utf8'));
    calls.push({ ...args, schema });
    const out = args.args[args.args.indexOf('-o') + 1];
    if (lastMessage !== null) fs.writeFileSync(out, lastMessage);
    return { code, stdout: '', stderr: '' };
  });
  return { run, calls };
};

describe('codex provider', () => {
  it('runs codex exec with the model, output schema, read-only sandbox and the prompt on stdin', async () => {
    const { run, calls } = fakeRunner(JSON.stringify({ assistantMessage: '에어팟만 챙기도록 바꿨어요.', planInput: plan }));
    const out = await createCodexProvider({ run, env: {} }).propose(input);
    expect(run).toHaveBeenCalledTimes(1);
    const { bin, args, stdin, cwd, schema } = calls[0] as typeof calls[0] & { schema: { required: string[] } };
    expect(bin).toBe('codex');
    expect(args.slice(0, 3)).toEqual(['exec', '-m', CODEX_DEFAULT_MODEL]);
    expect(args).toContain('--skip-git-repo-check');
    expect(args).toContain('--ephemeral');
    expect(args[args.indexOf('-s') + 1]).toBe('read-only');
    expect(args[args.length - 1]).toBe('-');
    expect(schema.required).toEqual(['assistantMessage', 'planInput']);
    expect(JSON.stringify(schema)).not.toContain('$ref');
    expect(cwd.startsWith(os.tmpdir())).toBe(true);
    expect(stdin).toContain(SYSTEM_PROMPT);
    expect(stdin).toContain('현재 설정: 없음');
    expect(stdin).toContain('사용자: 나는 에어팟을 자주 두고다녀');
    expect(out.assistantMessage).toBe('에어팟만 챙기도록 바꿨어요.');
    expect(LampPlanInputSchema.parse(out.planInput).items).toEqual(plan.items);
  });

  it('serializes a given config without calibration', () => {
    const prompt = buildPrompt({ messages: [{ role: 'user', content: 'a' }], currentConfig: DEFAULT_CONFIG });
    expect(prompt).toContain('현재 설정(JSON):');
    expect(prompt.split('현재 설정(JSON):')[1]).not.toContain('calibration');
  });

  it('omits item names from the prompt body when config is null', () => {
    const prompt = buildPrompt({ messages: [{ role: 'user', content: 'a' }], currentConfig: null });
    expect(prompt).toContain('현재 설정: 없음');
    expect(prompt.slice(prompt.indexOf('현재 설정: 없음'))).not.toContain('지갑');
  });

  it('cleans up its temp directory after the run', async () => {
    const { run, calls } = fakeRunner(JSON.stringify({ assistantMessage: '네', planInput: null }));
    await createCodexProvider({ run, env: {} }).propose(input);
    expect(fs.existsSync(calls[0].cwd)).toBe(false);
  });

  it('honours LLM_MODEL / CODEX_BIN and passes validation feedback', async () => {
    const { run, calls } = fakeRunner(JSON.stringify({ assistantMessage: '고쳤어요', planInput: plan }));
    await createCodexProvider({ run, model: 'gpt-6.1-sol', bin: '/opt/codex', env: {} }).propose({ ...input, validationFeedback: 'items 최대 3개' });
    expect(calls[0].bin).toBe('/opt/codex');
    expect(calls[0].args[2]).toBe('gpt-6.1-sol');
    expect(calls[0].stdin).toContain('검증에 실패했어요: items 최대 3개');
  });

  it('returns planInput null for chit-chat', async () => {
    const { run } = fakeRunner(JSON.stringify({ assistantMessage: '안녕하세요! 자주 잊는 물건이 있나요?', planInput: null }));
    const out = await createCodexProvider({ run, env: {} }).propose(input);
    expect(out.planInput).toBeNull();
    expect(out.assistantMessage).toContain('자주 잊는 물건');
  });

  it('throws when codex exits without a last message, without leaking output', async () => {
    const { run } = fakeRunner(null, 1);
    await expect(createCodexProvider({ run, env: {} }).propose(input)).rejects.toThrow(/codex exec failed \(exit 1\)/);
  });

  it('propagates runner errors such as timeouts', async () => {
    const run = vi.fn(async () => { throw new Error('codex timed out after 10ms'); });
    await expect(createCodexProvider({ run, env: {} }).propose(input)).rejects.toThrow(/timed out/);
  });

  it('parses fenced JSON and rejects garbage', () => {
    expect(parseLastMessage('```json\n{"assistantMessage":"ok","planInput":null}\n```').assistantMessage).toBe('ok');
    expect(() => parseLastMessage('not json')).toThrow(/non-JSON/);
    expect(() => parseLastMessage('{"assistantMessage":"","planInput":null}')).toThrow(/empty/);
  });

  it('drops a CODEX_HOME that does not exist but keeps a real one', () => {
    const missing = path.join(os.tmpdir(), 'lamp-codex-missing-' + Date.now());
    expect(sanitizeEnv({ CODEX_HOME: missing, PATH: '/bin' })).toEqual({ PATH: '/bin' });
    expect(sanitizeEnv({ CODEX_HOME: os.tmpdir() }).CODEX_HOME).toBe(os.tmpdir());
  });

  it('builds a wrapper schema around the plan schema and a prompt with the transcript', () => {
    const schema = buildOutputSchema() as { properties: { planInput: { anyOf: unknown[] } } };
    expect(schema.properties.planInput.anyOf).toHaveLength(2);
    const prompt = buildPrompt({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }], currentConfig: DEFAULT_CONFIG });
    expect(prompt).toContain('사용자: a\n도우미: b');
  });

  it('is selected by LLM_PROVIDER=codex without any key', () => {
    expect(getProvider({ LLM_PROVIDER: 'codex' }).id).toBe('codex');
  });
});
