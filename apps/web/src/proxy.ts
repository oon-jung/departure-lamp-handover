import { NextResponse, type NextRequest } from 'next/server';
import { OWNER_COOKIE } from '@/lib/auth/cookie';
import { getAuthSecret, verifySession } from '@/lib/auth/session';

export async function proxy(req: NextRequest): Promise<NextResponse> {
  const secret = getAuthSecret();
  const token = req.cookies.get(OWNER_COOKIE)?.value;
  if (secret && (await verifySession(token, secret))) return NextResponse.next();
  const res = NextResponse.redirect(new URL('/login?next=/apply', req.url));
  res.cookies.delete(OWNER_COOKIE);
  return res;
}

export const config = { matcher: ['/apply'] };
