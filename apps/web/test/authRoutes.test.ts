// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '@/lib/auth/password';
import { signSession, SESSION_TTL_MS } from '@/lib/auth/session';
import { POST as login, loginLimiter } from '@/app/api/auth/login/route';
import { POST as logout } from '@/app/api/auth/logout/route';
import { GET as session } from '@/app/api/auth/session/route';

const SECRET = 's'.repeat(40);
let hash: string | undefined;

const req = (password: string, ip = '1.1.1.1') =>
  new Request('http://localhost/api/auth/login', {
    method: 'POST',
    headers: { 'x-forwarded-for': ip, 'content-type': 'application/json' },
    body: JSON.stringify({ password }),
  });

describe('auth routes', () => {
  beforeEach(async () => {
    hash ??= await hashPassword('correct-horse', 4);
    process.env.OWNER_PASSWORD_HASH = hash;
    process.env.AUTH_COOKIE_SECRET = SECRET;
    loginLimiter.reset();
  });

  it('returns 503 when the hash or secret is missing', async () => {
    delete process.env.OWNER_PASSWORD_HASH;
    let res = await login(req('correct-horse'));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'auth_not_configured' });
    process.env.OWNER_PASSWORD_HASH = hash;
    process.env.AUTH_COOKIE_SECRET = 'short';
    res = await login(req('correct-horse'));
    expect(res.status).toBe(503);
  });

  it('sets a signed HttpOnly cookie on success', async () => {
    const res = await login(req('correct-horse'));
    expect(res.status).toBe(204);
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('lamp_owner=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie.toLowerCase()).toContain('samesite=lax');
    expect(cookie).toContain('Path=/');
  });

  it('returns 401 on a wrong password', async () => {
    const res = await login(req('nope'));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'invalid_password' });
  });

  it('rate limits the sixth attempt per IP', async () => {
    for (let i = 0; i < 5; i++) expect((await login(req('nope'))).status).toBe(401);
    const res = await login(req('nope'));
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBeTruthy();
    expect((await res.json()).error).toBe('rate_limited');
    expect((await login(req('nope', '2.2.2.2'))).status).toBe(401);
  });

  it('logout clears the cookie', async () => {
    const res = await logout();
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/lamp_owner=;/);
  });

  it('session reports owner from the cookie', async () => {
    const token = await signSession(Date.now() + SESSION_TTL_MS, SECRET);
    const ok = await session(
      new Request('http://localhost/api/auth/session', { headers: { cookie: `lamp_owner=${token}` } }),
    );
    expect(await ok.json()).toEqual({ owner: true });
    const no = await session(new Request('http://localhost/api/auth/session'));
    expect(await no.json()).toEqual({ owner: false });
  });
});
