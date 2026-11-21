import { PlanRequestSchema, type PlanResponse } from '@/lib/planRequest';
import { clientIp } from '@/lib/clientIp';
import { planLimiter } from '@/lib/rateLimit';
import { getProvider } from '@/lib/llm';
import { fallbackResponse, runPlan } from '@/lib/plan/pipeline';

export async function POST(req: Request): Promise<Response> {
  const limit = planLimiter.check(clientIp(req));
  if (!limit.ok) {
    return Response.json(
      { error: 'rate_limited', retryAfterSec: limit.retryAfterSec },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } },
    );
  }
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: 'invalid JSON body' }, { status: 400 });
  }
  const parsed = PlanRequestSchema.safeParse(json);
  if (!parsed.success) {
    const issues =
      process.env.NODE_ENV === 'production'
        ? parsed.error.issues.map(({ path }) => ({ path }))
        : parsed.error.issues;
    return Response.json({ error: 'invalid request', issues }, { status: 400 });
  }
  try {
    const body: PlanResponse = await runPlan(getProvider(), parsed.data);
    return Response.json(body);
  } catch (err) {
    const fallback = fallbackResponse(parsed.data.currentConfig);
    console.error('[api/plan] provider failed:', err instanceof Error ? err.name : 'unknown');
    return Response.json(
      {
        error: 'provider_failed',
        config: fallback.config,
        assistantMessage: fallback.assistantMessage,
      },
      { status: 502 },
    );
  }
}
