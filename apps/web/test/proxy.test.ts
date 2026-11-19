// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy, config } from '@/proxy';
import { signSession, SESSION_TTL_MS } from '@/lib/auth/session';

const SECRET = 'p'.repeat(40);
const apply = (cookie?: string) =>
  new NextRequest('http://localhost/apply', cookie ? { headers: { cookie: `lamp_owner=${cookie}` } } : {});

describe('proxy', () => {
  beforeEach(() => {
    process.env.AUTH_COOKIE_SECRET = SECRET;
  });

  it('matches only /apply', () => {
    expect(config.matcher).toEqual(['/apply']);
  });

  it('lets a valid cookie through', async () => {
    const res = await proxy(apply(await signSession(Date.now() + SESSION_TTL_MS, SECRET)));
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
  });

  it('redirects when the cookie is missing', async () => {
    const res = await proxy(apply());
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get('location')!);
    expect(loc.pathname + loc.search).toBe('/login?next=/apply');
  });

  it('redirects when the cookie is expired or tampered', async () => {
    const tokens = [await signSession(Date.now() - 1000, SECRET), `${Date.now() + 100000}.${'0'.repeat(64)}`];
    for (const token of tokens) {
      const res = await proxy(apply(token));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toContain('/login?next=/apply');
      expect(res.headers.get('set-cookie')).toMatch(/lamp_owner=;/);
    }
  });
});
