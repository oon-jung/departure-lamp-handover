// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { POST } from '@/app/api/plan/route';
import { PlanResponseSchema } from '@/lib/planRequest';

const call = (body: unknown) =>
  POST(
    new Request('http://localhost/api/plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

describe('POST /api/plan', () => {
  afterEach(() => vi.unstubAllEnvs());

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

  it('rejects oversized content and too many messages', async () => {
    const long = await call({ messages: [{ role: 'user', content: 'a'.repeat(2001) }], currentConfig: null });
    expect(long.status).toBe(400);
    const many = await call({
      messages: Array.from({ length: 21 }, () => ({ role: 'user', content: 'a' })),
      currentConfig: null,
    });
    expect(many.status).toBe(400);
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
    expect(body.config.items).toHaveLength(3);
    expect(typeof body.assistantMessage).toBe('string');
    spy.mockRestore();
  });
});
