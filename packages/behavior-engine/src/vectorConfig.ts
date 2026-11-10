import { DEFAULT_CONFIG } from '@lamp/schema';
import type { LampConfig, MotionType, ScenarioId } from '@lamp/schema';

/** Golden vector ids, in generation order. Single source for gen-vectors.ts and vectors.test.ts. */
export const VECTOR_IDS: readonly string[] = [
  'ITEM_MISSING_KEYS__pointing',
  'ITEM_MISSING_KEYS__nodding',
  'ITEM_MISSING_KEYS__shaking',
  'ALL_PACKED__pointing',
  'ALL_PACKED__nodding',
  'ALL_PACKED__shaking',
  'DOOR_OPEN_WARNING__pointing',
  'DOOR_OPEN_WARNING__nodding',
  'DOOR_OPEN_WARNING__shaking',
  'PICKUP_DURING_ALERT__default',
  'TWO_MISSING_REPEAT__default',
  'PRESENCE_TIMEOUT_MID_MOTION__default',
  'PARTIAL_PICKUP_DURING_ALERT__default',
];

/** Scenario id is the part before `__`. */
export function vectorScenarioId(id: string): ScenarioId {
  return id.split('__')[0] as ScenarioId;
}

/**
 * `<scenario>__default` keeps DEFAULT_CONFIG; `<scenario>__<motion>` overrides
 * behaviors.allReady.motion for ALL_PACKED and behaviors.missingItem.motion otherwise.
 */
export function vectorConfig(id: string): LampConfig {
  const config = structuredClone(DEFAULT_CONFIG);
  const suffix = id.split('__')[1];
  if (suffix !== undefined && suffix !== 'default') {
    if (vectorScenarioId(id) === 'ALL_PACKED') config.behaviors.allReady.motion = suffix as MotionType;
    else config.behaviors.missingItem.motion = suffix as MotionType;
  }
  return config;
}
