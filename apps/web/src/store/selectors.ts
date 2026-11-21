import type { ZodIssue } from 'zod';
import { LampConfigSchema, type ItemSlot, type LampConfig } from '@lamp/schema';
import { EMPTY_DRAFT } from './emptyDraft';

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const ak = Object.keys(ao);
  if (ak.length !== Object.keys(bo).length) return false;
  return ak.every((k) => k in bo && deepEqual(ao[k], bo[k]));
}

export function selectConfigIssues(config: LampConfig): ZodIssue[] {
  const r = LampConfigSchema.safeParse(config);
  return r.success ? [] : r.error.issues;
}

export function selectIsDirty(s: { draft: LampConfig; config: LampConfig | null }): boolean {
  return s.config === null ? !deepEqual(s.draft, EMPTY_DRAFT) : !deepEqual(s.draft, s.config);
}

export function selectEnabledItems(config: LampConfig): ItemSlot[] {
  return config.items.filter((i) => i.enabled);
}
