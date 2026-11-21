// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, LampPlanInputSchema } from '@lamp/schema';
import { getProvider } from '@/lib/llm';
import { FALLBACK_MESSAGE, FALLBACK_MESSAGE_EMPTY } from '@/lib/plan/pipeline';
import { POST } from '@/app/api/plan/route';
import { planLimiter } from '@/lib/rateLimit';
import { PlanResponseSchema } from '@/lib/planRequest';

vi.mock('@/lib/llm', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/llm')>();
  return { ...actual, getProvider: vi.fn(actual.getProvider) };
});

const call = (body: unknown) =>
  POST(
    new Request('http://localhost/api/plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

describe('POST /api/plan', () => {
  beforeEach(() => planLimiter.reset());

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.mocked(getProvider).mockReset();
    vi.mocked(getProvider).mockImplementation((await vi.importActual<typeof import('@/lib/llm')>('@/lib/llm')).getProvider);
  });

  it('returns 400 for empty messages', async () => {
    const res = await call({ messages: [], currentConfig: null });
    expect(res.status).toBe(400);
  });

  it('returns 400 for non-JSON body', async () => {
    const res = await POST(new Request('http://localhost/api/plan', { method: 'POST', body: 'x' }));
    expect(res.status).toBe(400);
  });

  it('returns a valid stub plan preserving calibration', async () => {
    const currentConfig = {
      ...DEFAULT_CONFIG,
      calibration: { ...DEFAULT_CONFIG.calibration, pan: { ...DEFAULT_CONFIG.calibration.pan, user: 45 } },
    };
    const res = await call({ messages: [{ role: 'user', content: '안녕' }], currentConfig });
    expect(res.status).toBe(200);
    const body = PlanResponseSchema.parse(await res.json());
    expect(body.configChanged).toBe(true);
    expect(body.config?.calibration).toEqual(currentConfig.calibration);
  });

  it('rejects 21 messages and 2001-char content before calling the provider', async () => {
    const propose = vi.fn();
    vi.mocked(getProvider).mockReturnValueOnce({ id: 'fake', propose });
    const long = await call({ messages: [{ role: 'user', content: 'a'.repeat(2001) }], currentConfig: null });
    expect(long.status).toBe(400);
    const many = await call({
      messages: Array.from({ length: 21 }, () => ({ role: 'user', content: 'a' })),
      currentConfig: null,
    });
    expect(many.status).toBe(400);
    expect(getProvider).not.toHaveBeenCalled();
    expect(propose).not.toHaveBeenCalled();
  });

  it('falls back to DEFAULT_CONFIG after one retry, keeping the caller calibration', async () => {
    const good = LampPlanInputSchema.parse(DEFAULT_CONFIG);
    const bad = { ...good, items: [{ ...good.items[0], oledLabel: '지갑' }, ...good.items.slice(1)] };
    const propose = vi.fn().mockResolvedValue({ assistantMessage: 'x', planInput: bad });
    vi.mocked(getProvider).mockReturnValueOnce({ id: 'fake', propose });
    const calibration = {
      ...DEFAULT_CONFIG.calibration,
      pan: { ...DEFAULT_CONFIG.calibration.pan, user: 45 },
    };
    const currentConfig = {
      ...DEFAULT_CONFIG,
      behaviors: {
        ...DEFAULT_CONFIG.behaviors,
        missingItem: { ...DEFAULT_CONFIG.behaviors.missingItem, intensity: 'high' as const },
      },
      timing: { ...DEFAULT_CONFIG.timing, repeatIntervalMs: 8000 },
      calibration,
    };
    const res = await call({ messages: [{ role: 'user', content: '안녕' }], currentConfig });
    expect(res.status).toBe(200);
    expect(propose).toHaveBeenCalledTimes(2);
    const body = PlanResponseSchema.parse(await res.json());
    expect(body.assistantMessage).toBe(FALLBACK_MESSAGE);
    expect(body.assistantMessage).toBe('제안을 만들지 못해 기본 설정으로 시작합니다. 직접 다듬기에서 바꿔 보세요.');
    expect(body.configChanged).toBe(true);
    expect(body.config).toEqual({ ...DEFAULT_CONFIG, calibration });
  });

  it('reduces 400 issues to paths in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const res = await call({ messages: [], currentConfig: null });
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.issues[0]).toEqual({ path: ['messages'] });
  });

  it('returns 502 with a fallback config when the provider is not configured', async () => {
    vi.stubEnv('LLM_PROVIDER', 'claude');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await call({ messages: [{ role: 'user', content: '안녕' }], currentConfig: null });
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.error).toBe('provider_failed');
    expect(body).toEqual({ error: 'provider_failed', config: null, assistantMessage: FALLBACK_MESSAGE_EMPTY });
    spy.mockRestore();
  });

  it('returns 502 with the default-based fallback when a config exists', async () => {
    vi.stubEnv('LLM_PROVIDER', 'claude');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await call({ messages: [{ role: 'user', content: '안녕' }], currentConfig: DEFAULT_CONFIG });
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.config.items).toHaveLength(3);
    expect(body.assistantMessage).toBe(FALLBACK_MESSAGE);
    spy.mockRestore();
  });

  it('returns 429 with Retry-After on the 11th call from one IP, before parsing or provider', async () => {
    const ok = JSON.stringify({ messages: [{ role: 'user', content: '안녕' }], currentConfig: null });
    const send = (ip: string, body = ok) =>
      POST(new Request('http://localhost/api/plan', { method: 'POST', headers: { 'x-forwarded-for': ip }, body }));
    for (let i = 0; i < 10; i++) expect((await send('9.9.9.9')).status).toBe(200);
    vi.mocked(getProvider).mockClear();
    const res = await send('9.9.9.9', 'not json');
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error).toBe('rate_limited');
    expect(body.retryAfterSec).toBeGreaterThanOrEqual(1);
    expect(body.retryAfterSec).toBeLessThanOrEqual(60);
    expect(res.headers.get('Retry-After')).toBe(String(body.retryAfterSec));
    expect(getProvider).not.toHaveBeenCalled();
    expect((await send('8.8.8.8')).status).toBe(200);
  });
});
