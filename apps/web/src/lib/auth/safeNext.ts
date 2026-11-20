const FALLBACK = '/apply';

/** Returns a same-origin relative path from a user-supplied `next` value, else /apply. */
export function safeNext(raw: string | null, origin: string): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return FALLBACK;
  if (!/^[\x21-\x7e]+$/.test(raw)) return FALLBACK;
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin) return FALLBACK;
    const out = url.pathname + url.search + url.hash;
    if (!/^\/[^/\\]/.test(out)) return FALLBACK;
    if (/%2f|%5c/i.test(out)) return FALLBACK;
    if (new URL(out, origin).origin !== origin) return FALLBACK;
    return out;
  } catch {
    return FALLBACK;
  }
}
