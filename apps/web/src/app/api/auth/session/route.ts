import { NextRequest } from 'next/server';
import { OWNER_COOKIE } from '@/lib/auth/cookie';
import { getAuthSecret, verifySession } from '@/lib/auth/session';

export async function GET(req: Request): Promise<Response> {
  const secret = getAuthSecret();
  const token = new NextRequest(req).cookies.get(OWNER_COOKIE)?.value;
  const owner = secret ? await verifySession(token, secret) : false;
  return Response.json({ owner }, { headers: { 'Cache-Control': 'no-store' } });
}
