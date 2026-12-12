import {
  LampConfigSchema,
  LampPlanInputSchema,
  mergePlanIntoConfig,
} from '@lamp/schema';
import { summarizeChanges } from './summarizeChanges';
import type { PlanProvider } from '@/lib/llm/types';
import type { PlanRequest, PlanResponse } from '@/lib/planRequest';

export const FALLBACK_MESSAGE =
  '요청한 변경을 반영하지 못했어요. 다시 시도해 주세요.';

export const FALLBACK_MESSAGE_EMPTY =
  '제안을 만들지 못했어요. 다시 말해 주시거나 직접 설정에서 물건을 추가해 주세요.';

export function fallbackResponse(current: PlanRequest['currentConfig']): PlanResponse {
  return {
    assistantMessage: current ? FALLBACK_MESSAGE : FALLBACK_MESSAGE_EMPTY,
    config: null,
    configChanged: false,
  };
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
      return { assistantMessage: out.assistantMessage.trim() || summarizeChanges(req.currentConfig, config), config, configChanged: true };
    }
    validationFeedback = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
  }
  return fallbackResponse(req.currentConfig);
}
