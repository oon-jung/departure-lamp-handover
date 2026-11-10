import { z } from 'zod';

export const ScenarioEventSchema = z.discriminatedUnion('type', [
  z.object({ tMs: z.number().int().min(0), type: z.literal('pir'), value: z.boolean() }).strict(),
  z
    .object({
      tMs: z.number().int().min(0),
      type: z.literal('switch'),
      index: z.union([z.literal(0), z.literal(1), z.literal(2)]),
      remaining: z.boolean(),
    })
    .strict(),
  z.object({ tMs: z.number().int().min(0), type: z.literal('door'), open: z.boolean() }).strict(),
]);

export const ScenarioSchema = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1),
    initialRemaining: z.tuple([z.boolean(), z.boolean(), z.boolean()]),
    events: z.array(ScenarioEventSchema),
    endMs: z.number().int().positive(),
  })
  .strict();

export type ScenarioEvent = z.infer<typeof ScenarioEventSchema>;
export type Scenario = z.infer<typeof ScenarioSchema>;

export type ScenarioId =
  | 'ITEM_MISSING_KEYS'
  | 'ALL_PACKED'
  | 'DOOR_OPEN_WARNING'
  | 'PICKUP_DURING_ALERT'
  | 'TWO_MISSING_REPEAT'
  | 'PRESENCE_TIMEOUT_MID_MOTION'
  | 'PARTIAL_PICKUP_DURING_ALERT';

export const SCENARIOS: Record<ScenarioId, Scenario> = {
  ITEM_MISSING_KEYS: {
    id: 'ITEM_MISSING_KEYS',
    label: 'Keys left behind',
    initialRemaining: [false, true, false],
    events: [{ tMs: 500, type: 'pir', value: true }],
    endMs: 8000,
  },
  ALL_PACKED: {
    id: 'ALL_PACKED',
    label: 'Everything packed',
    initialRemaining: [false, false, false],
    events: [
      { tMs: 500, type: 'pir', value: true },
      { tMs: 3000, type: 'pir', value: false },
    ],
    endMs: 6000,
  },
  DOOR_OPEN_WARNING: {
    id: 'DOOR_OPEN_WARNING',
    label: 'Door opened with item missing',
    initialRemaining: [false, true, false],
    events: [
      { tMs: 500, type: 'pir', value: true },
      { tMs: 4000, type: 'door', open: true },
    ],
    endMs: 12000,
  },
  PICKUP_DURING_ALERT: {
    id: 'PICKUP_DURING_ALERT',
    label: 'Item picked up during alert',
    initialRemaining: [false, true, false],
    events: [
      { tMs: 500, type: 'pir', value: true },
      { tMs: 2500, type: 'switch', index: 1, remaining: false },
    ],
    endMs: 8000,
  },
  TWO_MISSING_REPEAT: {
    id: 'TWO_MISSING_REPEAT',
    label: 'Two items missing, repeat alert',
    initialRemaining: [true, true, false],
    events: [{ tMs: 500, type: 'pir', value: true }],
    endMs: 24000,
  },
  // Person leaves without the keys: last PIR high at 980, so the presence timeout (20000)
  // fires at 20980 while the second alert (15700..21500) is still holding the gaze.
  PRESENCE_TIMEOUT_MID_MOTION: {
    id: 'PRESENCE_TIMEOUT_MID_MOTION',
    label: 'Person leaves mid re-alert',
    initialRemaining: [false, true, false],
    events: [
      { tMs: 500, type: 'pir', value: true },
      { tMs: 1000, type: 'pir', value: false },
    ],
    endMs: 24000,
  },
  // wallet (1순위, gaze 대상) 집음 → keys로 gaze 갱신, D4. 재알림 타이머 리셋: 2500 + max(15000, 5800) = 17500 (리셋 없으면 15700)
  PARTIAL_PICKUP_DURING_ALERT: {
    id: 'PARTIAL_PICKUP_DURING_ALERT',
    label: 'Top item picked up during alert',
    initialRemaining: [true, true, false],
    events: [
      { tMs: 500, type: 'pir', value: true },
      { tMs: 2500, type: 'switch', index: 0, remaining: false },
    ],
    endMs: 18000,
  },
};
