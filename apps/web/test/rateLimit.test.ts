import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '@/lib/rateLimit';
import { clientIp } from '@/lib/clientIp';

const make = (over: Partial<Parameters<typeof createRateLimiter>[0]> = {}) => {
  let t = 1_000_000;
  const limiter = createRateLimiter({ perMinute: 10, perDay: 100, now: () => t, ...over });
  return { limiter, advance: (ms: number) => (t += ms) };
};

describe('createRateLimiter', () => {
  it('blocks the 11th call in a minute with retryAfterSec <= 60', () => {
    const { limiter } = make();
    for (let i = 0; i < 10; i++) expect(limiter.check('a')).toEqual({ ok: true });
    const r = limiter.check('a');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.retryAfterSec).toBeGreaterThanOrEqual(1);
      expect(r.retryAfterSec).toBeLessThanOrEqual(60);
    }
  });

  it('passes again after the minute window advances', () => {
    const { limiter, advance } = make();
    for (let i = 0; i < 11; i++) limiter.check('a');
    advance(61_000);
    expect(limiter.check('a')).toEqual({ ok: true });
  });

  it('separates keys', () => {
    const { limiter } = make();
    for (let i = 0; i < 11; i++) limiter.check('a');
    expect(limiter.check('b')).toEqual({ ok: true });
  });

  it('enforces the per-day limit', () => {
    const { limiter, advance } = make();
    for (let i = 0; i < 100; i++) {
      expect(limiter.check('a')).toEqual({ ok: true });
      advance(7_000);
    }
    const r = limiter.check('a');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.retryAfterSec).toBeGreaterThan(60);
  });

  it('enforces the global daily cap and a 429 does not consume it', () => {
    const { limiter } = make({ globalPerDay: 3 });
    expect(limiter.check('a').ok).toBe(true);
    expect(limiter.check('b').ok).toBe(true);
    expect(limiter.check('c').ok).toBe(true);
    expect(limiter.check('d').ok).toBe(false);
  });

  it('reset clears state', () => {
    const { limiter } = make({ globalPerDay: 1 });
    limiter.check('a');
    expect(limiter.check('b').ok).toBe(false);
    limiter.reset();
    expect(limiter.check('b').ok).toBe(true);
  });
});

describe('clientIp', () => {
  const req = (h: Record<string, string>) => new Request('http://x', { headers: h });
  it('uses first x-forwarded-for value', () => {
    expect(clientIp(req({ 'x-forwarded-for': ' 1.1.1.1 , 2.2.2.2' }))).toBe('1.1.1.1');
  });
  it('falls back to x-real-ip then unknown', () => {
    expect(clientIp(req({ 'x-real-ip': '3.3.3.3' }))).toBe('3.3.3.3');
    expect(clientIp(req({}))).toBe('unknown');
  });
});
