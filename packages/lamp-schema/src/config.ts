import { z } from 'zod';

export const ItemIdSchema = z.enum(['wallet', 'keys', 'umbrella', 'earbuds', 'custom']);
export const MotionTypeSchema = z.enum(['pointing', 'nodding', 'shaking', 'none']);
export const IntensitySchema = z.enum(['low', 'medium', 'high']);
export const LedPatternSchema = z.enum(['steady', 'pulse', 'blink']);
export const SwitchIndexSchema = z.union([z.literal(0), z.literal(1), z.literal(2)]);

export const SITUATIONS = ['missingItem', 'allReady', 'doorWarning'] as const;
export type Situation = (typeof SITUATIONS)[number];

export const ItemSlotSchema = z
  .object({
    id: ItemIdSchema,
    // max 12 chars: firmware ItemSlot.label is 12 × 3 UTF-8 bytes + NUL (LampConfig.h)
    label: z.string().min(1).max(12),
    oledLabel: z.string().regex(/^[\x20-\x7E]{1,10}$/),
    enabled: z.boolean(),
    switchIndex: SwitchIndexSchema,
  })
  .strict();

export const BehaviorSpecSchema = z
  .object({
    motion: MotionTypeSchema,
    intensity: IntensitySchema,
    repeat: z.number().int().min(1).max(5),
    durationMs: z.number().int().min(500).max(10000).multipleOf(20),
    led: z
      .object({
        brightness: z.number().int().min(0).max(100),
        pattern: LedPatternSchema,
      })
      .strict(),
    showReasonOnOled: z.boolean(),
  })
  .strict();

const angle = z.number().int().min(0).max(180);

export const LampConfigSchema = z
  .object({
    schemaVersion: z.literal(1),
    // max 20 chars: firmware LampConfig.name is 20 × 3 UTF-8 bytes + NUL (LampConfig.h)
    name: z.string().min(1).max(20),
    items: z.array(ItemSlotSchema).min(1).max(3).superRefine((items, ctx) => {
      const seen = new Set<number>();
      for (const item of items) {
        if (seen.has(item.switchIndex)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `duplicate switchIndex ${item.switchIndex}`,
          });
          return;
        }
        seen.add(item.switchIndex);
      }
    }),
    behaviors: z
      .object({
        missingItem: BehaviorSpecSchema,
        allReady: BehaviorSpecSchema,
        doorWarning: BehaviorSpecSchema,
      })
      .strict(),
    timing: z
      .object({
        checkDelayMs: z.number().int().min(0).max(3000).multipleOf(20),
        repeatIntervalMs: z.number().int().min(1000).max(120000).multipleOf(20),
        presenceTimeoutMs: z.number().int().min(1000).max(300000).multipleOf(20),
        pirCooldownMs: z.number().int().min(0).max(60000).multipleOf(20),
      })
      .strict(),
    idle: z.object({ ledBrightness: z.number().int().min(0).max(100) }).strict(),
    calibration: z
      .object({
        pan: z
          .object({ rest: angle, user: angle, slots: z.tuple([angle, angle, angle]) })
          .strict(),
        tilt: z.object({ rest: angle, down: angle }).strict(),
      })
      .strict(),
  })
  .strict();

export const LampPlanInputSchema = LampConfigSchema.omit({
  calibration: true,
  schemaVersion: true,
}).strip();

export type LampConfig = z.infer<typeof LampConfigSchema>;
export type LampPlanInput = z.infer<typeof LampPlanInputSchema>;
export type ItemSlot = z.infer<typeof ItemSlotSchema>;
export type ItemId = z.infer<typeof ItemIdSchema>;
export type BehaviorSpec = z.infer<typeof BehaviorSpecSchema>;
export type MotionType = z.infer<typeof MotionTypeSchema>;
export type Intensity = z.infer<typeof IntensitySchema>;
export type LedPattern = z.infer<typeof LedPatternSchema>;
