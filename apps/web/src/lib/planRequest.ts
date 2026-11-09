import { z } from 'zod';
import { LampConfigSchema } from '@lamp/schema';

export const PlanRequestSchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1) }))
    .min(1),
  currentConfig: LampConfigSchema.nullable(),
});

export const PlanResponseSchema = z.object({
  assistantMessage: z.string(),
  config: LampConfigSchema.nullable(),
  configChanged: z.boolean(),
});

export type PlanRequest = z.infer<typeof PlanRequestSchema>;
export type PlanResponse = z.infer<typeof PlanResponseSchema>;
