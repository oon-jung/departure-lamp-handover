import { DEFAULT_CONFIG, LampPlanInputSchema, mergePlanIntoConfig } from '@lamp/schema';
import { PlanRequestSchema, type PlanResponse } from '@/lib/planRequest';

export async function POST(req: Request): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: 'invalid JSON body' }, { status: 400 });
  }
  const parsed = PlanRequestSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: 'invalid request', issues: parsed.error.issues }, { status: 400 });
  }
  // Stub: always proposes default behavior, keeping the caller's calibration. Real AI in Plan 2.
  const plan = LampPlanInputSchema.parse(DEFAULT_CONFIG);
  const body: PlanResponse = {
    assistantMessage: '기본 설정을 제안드릴게요. (AI 연동은 Plan 2에서)',
    config: mergePlanIntoConfig(plan, parsed.data.currentConfig),
    configChanged: true,
  };
  return Response.json(body);
}
