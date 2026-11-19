import { PlanRequestSchema, type PlanResponse } from '@/lib/planRequest';
import { getProvider } from '@/lib/llm';
import { FALLBACK_MESSAGE, fallbackConfig, runPlan } from '@/lib/plan/pipeline';

export async function POST(req: Request): Promise<Response> {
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
    console.error('[api/plan] provider failed:', err instanceof Error ? err.name : 'unknown');
    return Response.json(
      {
        error: 'provider_failed',
        config: fallbackConfig(parsed.data.currentConfig),
        assistantMessage: FALLBACK_MESSAGE,
      },
      { status: 502 },
    );
  }
}
