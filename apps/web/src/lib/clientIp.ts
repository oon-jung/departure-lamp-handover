export function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  const real = req.headers.get('x-real-ip')?.trim();
  return real || 'unknown';
}
