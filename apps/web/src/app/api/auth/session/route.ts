import { OWNER_COOKIE, readCookie } from '@/lib/auth/cookie';
import { getAuthSecret, verifySession } from '@/lib/auth/session';

export async function GET(req: Request): Promise<Response> {
  const secret = getAuthSecret();
  const token = readCookie(req, OWNER_COOKIE);
  const owner = secret ? await verifySession(token, secret) : false;
  return Response.json({ owner }, { headers: { 'Cache-Control': 'no-store' } });
}
