import { NextResponse } from 'next/server';
import { OWNER_COOKIE } from '@/lib/auth/cookie';

export async function POST(): Promise<Response> {
  const res = new NextResponse(null, { status: 204 });
  res.cookies.delete(OWNER_COOKIE);
  return res;
}
