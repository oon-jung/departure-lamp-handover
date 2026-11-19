import { DEFAULT_CONFIG, type LampConfig } from '@lamp/schema';
import type { PlanProvider, ProviderInput, ProviderOutput } from './types';

const ITEM_KEYWORDS: Record<string, string[]> = {
  wallet: ['지갑', 'wallet'],
  keys: ['열쇠', '키', 'keys'],
  umbrella: ['우산', 'umbrella'],
};
const QUIET = ['조용', '은은', '작게'];
const STRONG = ['확실', '강하게', '크게'];
const FAST = ['빨리', '자주'];
const SLOW = ['천천히', '가끔'];

const hasAny = (text: string, words: string[]) => words.some((w) => text.includes(w));

function propose({ messages, currentConfig }: ProviderInput): ProviderOutput {
  const base: LampConfig = currentConfig ?? DEFAULT_CONFIG;
  const last = [...messages].reverse().find((m) => m.role === 'user');
  const text = (last?.content ?? '').toLowerCase();

  // Mentioned items first (in mention order); the rest keep their relative order.
  const mentioned = base.items
    .map((item) => {
      const positions = (ITEM_KEYWORDS[item.id] ?? [])
        .map((k) => text.indexOf(k))
        .filter((p) => p >= 0);
      return { item, pos: positions.length ? Math.min(...positions) : -1 };
    })
    .filter((m) => m.pos >= 0)
    .sort((a, b) => a.pos - b.pos)
    .map((m) => m.item);
  const items = [...mentioned, ...base.items.filter((i) => !mentioned.includes(i))];

  const intensity = hasAny(text, QUIET) ? 'low' : hasAny(text, STRONG) ? 'high' : null;
  const repeatIntervalMs = hasAny(text, FAST) ? 8000 : hasAny(text, SLOW) ? 30000 : null;

  const behaviors = {
    missingItem: { ...base.behaviors.missingItem },
    allReady: { ...base.behaviors.allReady },
    doorWarning: { ...base.behaviors.doorWarning },
  };
  if (intensity) for (const b of Object.values(behaviors)) b.intensity = intensity;

  const { calibration, ...withoutCalibration } = base;
  void calibration;
  const planInput = {
    ...withoutCalibration,
    items,
    behaviors,
    timing: { ...base.timing, ...(repeatIntervalMs ? { repeatIntervalMs } : {}) },
  };

  const changes: string[] = [];
  if (mentioned.length) changes.push(`${mentioned.map((i) => i.label).join(', ')}을(를) 먼저 챙기도록`);
  if (intensity) changes.push(intensity === 'low' ? '동작을 은은하게' : '동작을 확실하게');
  if (repeatIntervalMs) changes.push(`${repeatIntervalMs / 1000}초마다 다시 알려 주도록`);
  const summary = changes.length ? `${changes.join(', ')} 바꿨어요.` : '기본 설정을 그대로 제안드려요.';

  return { assistantMessage: `${summary} 직접 다듬기에서 더 바꿀 수 있어요.`, planInput };
}

export function createStubProvider(): PlanProvider {
  return { id: 'stub', propose: async (input) => propose(input) };
}
