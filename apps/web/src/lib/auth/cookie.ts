export const OWNER_COOKIE = 'lamp_owner';

export function cookieOptions(expMs: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: new Date(expMs),
  };
}
