// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SESSION_TTL_MS, signSession, verifySession } from '@/lib/auth/session';

const SECRET = 'x'.repeat(40);

describe('session token', () => {
  it('round-trips a valid token', async () => {
    const now = 1_000_000;
    const token = await signSession(now + SESSION_TTL_MS, SECRET);
    expect(await verifySession(token, SECRET, now)).toBe(true);
  });

  it('rejects expired, tampered, wrong-secret and malformed tokens', async () => {
    const now = 1_000_000;
    const exp = now + 1000;
    const token = await signSession(exp, SECRET);
    expect(await verifySession(token, SECRET, exp + 1)).toBe(false);
    const sig = token.split('.')[1];
    expect(await verifySession(`${exp + 5000}.${sig}`, SECRET, now)).toBe(false);
    expect(await verifySession(token, 'y'.repeat(40), now)).toBe(false);
    expect(await verifySession(undefined, SECRET, now)).toBe(false);
    for (const bad of ['', 'abc', 'abc.def', `${exp}.`, `${exp}.zz`, `${exp}.${sig}.x`]) {
      expect(await verifySession(bad, SECRET, now)).toBe(false);
    }
  });
});
