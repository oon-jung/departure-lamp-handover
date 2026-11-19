// Web Crypto only, so the same code runs in the proxy and in route handlers.
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
export const MIN_SECRET_LENGTH = 32;

const enc = new TextEncoder();

async function hmacHex(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function signSession(expMs: number, secret: string): Promise<string> {
  return `${expMs}.${await hmacHex(String(expMs), secret)}`;
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifySession(
  token: string | undefined,
  secret: string,
  nowMs = Date.now(),
): Promise<boolean> {
  if (!token) return false;
  const m = /^(\d{1,16})\.([0-9a-f]{64})$/.exec(token);
  if (!m) return false;
  const exp = Number(m[1]);
  if (!Number.isSafeInteger(exp) || exp <= nowMs) return false;
  return safeEqual(await hmacHex(m[1], secret), m[2]);
}

/** Reads AUTH_COOKIE_SECRET at call time; undefined when missing or too short. */
export function getAuthSecret(): string | undefined {
  const s = process.env.AUTH_COOKIE_SECRET;
  return s && s.length >= MIN_SECRET_LENGTH ? s : undefined;
}
