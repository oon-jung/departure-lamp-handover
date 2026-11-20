// Fixed-window in-memory rate limiter. Counters are per serverless instance.
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number };

export interface RateLimiterOptions {
  perMinute: number;
  perDay: number;
  globalPerDay?: number;
  now?: () => number;
}

interface Window {
  start: number;
  count: number;
}

export function createRateLimiter(opts: RateLimiterOptions) {
  const now = opts.now ?? Date.now;
  const minutes = new Map<string, Window>();
  const days = new Map<string, Window>();
  let global: Window = { start: 0, count: 0 };

  const current = (map: Map<string, Window>, key: string, size: number, t: number): Window => {
    const w = map.get(key);
    if (w && t - w.start < size) return w;
    const fresh = { start: t - (t % size), count: 0 };
    map.set(key, fresh);
    return fresh;
  };
  const retry = (w: Window, size: number, t: number) =>
    Math.max(1, Math.ceil((w.start + size - t) / 1000));
  const sweep = (map: Map<string, Window>, size: number, t: number) => {
    for (const [k, w] of map) if (t - w.start >= size) map.delete(k);
  };

  return {
    check(key: string): RateLimitResult {
      const t = now();
      sweep(minutes, MINUTE_MS, t);
      sweep(days, DAY_MS, t);
      const m = current(minutes, key, MINUTE_MS, t);
      if (m.count >= opts.perMinute) return { ok: false, retryAfterSec: retry(m, MINUTE_MS, t) };
      const d = current(days, key, DAY_MS, t);
      if (d.count >= opts.perDay) return { ok: false, retryAfterSec: retry(d, DAY_MS, t) };
      if (opts.globalPerDay !== undefined) {
        if (t - global.start >= DAY_MS) global = { start: t - (t % DAY_MS), count: 0 };
        if (global.count >= opts.globalPerDay) {
          return { ok: false, retryAfterSec: retry(global, DAY_MS, t) };
        }
        global.count++;
      }
      m.count++;
      d.count++;
      return { ok: true };
    },
    reset(): void {
      minutes.clear();
      days.clear();
      global = { start: 0, count: 0 };
    },
  };
}

export const planLimiter = createRateLimiter({
  perMinute: 10,
  perDay: 100,
  globalPerDay: Number(process.env.PLAN_DAILY_CAP ?? 2000),
});
