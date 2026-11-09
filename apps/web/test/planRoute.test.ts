// @vitest-environment node
import { describe, expect, it } from 'vitest';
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
});
