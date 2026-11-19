import {
  DEFAULT_CONFIG,
  LampConfigSchema,
  LampPlanInputSchema,
  mergePlanIntoConfig,
} from '@lamp/schema';
import type { PlanProvider } from '@/lib/llm/types';
import type { PlanRequest, PlanResponse } from '@/lib/planRequest';

export const FALLBACK_MESSAGE =
  '제안을 만들지 못해 기본 설정으로 시작합니다. 직접 다듬기에서 바꿔 보세요.';

export function fallbackConfig(currentConfig: PlanRequest['currentConfig']) {
  return mergePlanIntoConfig(LampPlanInputSchema.parse(DEFAULT_CONFIG), currentConfig);
}

export async function runPlan(provider: PlanProvider, req: PlanRequest): Promise<PlanResponse> {
  let validationFeedback: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const out = await provider.propose({
      messages: req.messages,
      currentConfig: req.currentConfig,
      validationFeedback,
    });
    if (out.planInput === null) {
      return { assistantMessage: out.assistantMessage, config: null, configChanged: false };
    }
    const parsed = LampPlanInputSchema.safeParse(out.planInput);
    if (parsed.success) {
      const config = LampConfigSchema.parse(mergePlanIntoConfig(parsed.data, req.currentConfig));
      return { assistantMessage: out.assistantMessage, config, configChanged: true };
    }
    validationFeedback = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
  }
  return {
    assistantMessage: FALLBACK_MESSAGE,
    config: fallbackConfig(req.currentConfig),
    configChanged: true,
  };
}
