import { NextResponse } from 'next/server';
import { clientIp } from '@/lib/clientIp';
import { createRateLimiter } from '@/lib/rateLimit';
import { verifyPassword } from '@/lib/auth/password';
import { SESSION_TTL_MS, getAuthSecret, signSession } from '@/lib/auth/session';
import { OWNER_COOKIE, cookieOptions } from '@/lib/auth/cookie';

export const loginLimiter = createRateLimiter({ perMinute: 5, perDay: 1000 });

export async function POST(req: Request): Promise<Response> {
  const hash = process.env.OWNER_PASSWORD_HASH;
  const secret = getAuthSecret();
  if (!hash || !secret) return Response.json({ error: 'auth_not_configured' }, { status: 503 });

  const limit = loginLimiter.check(clientIp(req));
  if (!limit.ok) {
    return Response.json(
      { error: 'rate_limited', retryAfterSec: limit.retryAfterSec },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } },
    );
  }

  let password: unknown;
  try {
    password = ((await req.json()) as { password?: unknown }).password;
  } catch {
    return Response.json({ error: 'invalid_password' }, { status: 401 });
  }
  if (typeof password !== 'string' || !(await verifyPassword(password, hash))) {
    return Response.json({ error: 'invalid_password' }, { status: 401 });
  }

  const expMs = Date.now() + SESSION_TTL_MS;
  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(OWNER_COOKIE, await signSession(expMs, secret), cookieOptions(expMs));
  return res;
}
