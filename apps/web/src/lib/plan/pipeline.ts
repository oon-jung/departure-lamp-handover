import {
  DEFAULT_CONFIG,
  LampConfigSchema,
  type LampConfig,
  LampPlanInputSchema,
  mergePlanIntoConfig,
} from '@lamp/schema';
import type { PlanProvider } from '@/lib/llm/types';
import type { PlanRequest, PlanResponse } from '@/lib/planRequest';

export const FALLBACK_MESSAGE =
  '제안을 만들지 못해 기본 설정으로 시작합니다. 직접 다듬기에서 바꿔 보세요.';

export const FALLBACK_MESSAGE_EMPTY =
  '제안을 만들지 못했어요. 다시 말해 주시거나 직접 설정에서 물건을 추가해 주세요.';

/** 설정이 없으면 기본 물건을 채우지 않고 null을 돌려준다. */
export function fallbackConfig(current: PlanRequest['currentConfig']): LampConfig | null {
  if (current === null) return null;
  return mergePlanIntoConfig(LampPlanInputSchema.parse(DEFAULT_CONFIG), current);
}

export function fallbackResponse(current: PlanRequest['currentConfig']): PlanResponse {
  return {
    assistantMessage: current ? FALLBACK_MESSAGE : FALLBACK_MESSAGE_EMPTY,
    config: fallbackConfig(current),
    configChanged: current !== null,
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
      return { assistantMessage: out.assistantMessage, config, configChanged: true };
    }
    validationFeedback = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
  }
  return fallbackResponse(req.currentConfig);
}
