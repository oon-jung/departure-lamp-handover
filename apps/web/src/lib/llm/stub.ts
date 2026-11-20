import { DEFAULT_CONFIG, type ItemId, type ItemSlot, type LampConfig } from '@lamp/schema';
import type { PlanProvider, ProviderInput, ProviderOutput } from './types';

/** 스텁이 알아듣는 물건. 받침판은 3개뿐이라 새 물건은 언급되지 않은 물건의 자리를 가져간다. */
const KNOWN_ITEMS: Record<Exclude<ItemId, 'custom'>, { keywords: string[]; label: string; oledLabel: string }> = {
  wallet: { keywords: ['지갑', 'wallet'], label: '지갑', oledLabel: 'Wallet' },
  keys: { keywords: ['열쇠', '키', 'keys'], label: '열쇠', oledLabel: 'Keys' },
  umbrella: { keywords: ['우산', 'umbrella'], label: '우산', oledLabel: 'Umbrella' },
  earbuds: { keywords: ['에어팟', '이어폰', '이어버드', 'earbuds', 'airpods'], label: '에어팟', oledLabel: 'Earbuds' },
};
const QUIET = ['조용', '은은', '작게'];
const STRONG = ['확실', '강하게', '크게'];
const FAST = ['빨리', '자주'];
const SLOW = ['천천히', '가끔'];

const hasAny = (text: string, words: string[]) => words.some((w) => text.includes(w));

/** 언급된 순서대로 물건 id를 돌려준다. */
function mentionedIds(text: string): Exclude<ItemId, 'custom'>[] {
  return (Object.keys(KNOWN_ITEMS) as Exclude<ItemId, 'custom'>[])
    .map((id) => {
      const positions = KNOWN_ITEMS[id].keywords.map((k) => text.indexOf(k)).filter((p) => p >= 0);
      return { id, pos: positions.length ? Math.min(...positions) : -1 };
    })
    .filter((m) => m.pos >= 0)
    .sort((a, b) => a.pos - b.pos)
    .map((m) => m.id);
}

/**
 * 언급된 물건을 앞에 두고 나머지는 기존 순서를 지킨다. 아직 받침판에 없는 물건은
 * 언급되지 않은 물건 중 우선순위가 가장 낮은 것의 받침판(switchIndex)을 가져간다.
 */
function reorderItems(base: ItemSlot[], mentioned: Exclude<ItemId, 'custom'>[]): ItemSlot[] {
  const unmentioned = base.filter((i) => !mentioned.includes(i.id as Exclude<ItemId, 'custom'>));
  const first: ItemSlot[] = [];
  for (const id of mentioned) {
    const existing = base.find((i) => i.id === id);
    if (existing) {
      first.push(existing);
      continue;
    }
    const victim = unmentioned.pop();
    if (!victim) break; // 받침판이 모두 언급된 물건으로 찼다
    const { label, oledLabel } = KNOWN_ITEMS[id];
    first.push({ id, label, oledLabel, enabled: true, switchIndex: victim.switchIndex });
  }
  return [...first, ...unmentioned];
}

function propose({ messages, currentConfig }: ProviderInput): ProviderOutput {
  const base: LampConfig = currentConfig ?? DEFAULT_CONFIG;
  const last = [...messages].reverse().find((m) => m.role === 'user');
  const text = (last?.content ?? '').toLowerCase();

  const mentioned = mentionedIds(text);
  const items = reorderItems(base.items, mentioned);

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
  const added = mentioned.filter((id) => !base.items.some((i) => i.id === id));
  if (added.length) changes.push(`${added.map((id) => KNOWN_ITEMS[id].label).join(', ')}을(를) 받침판에 추가하고`);
  if (mentioned.length) changes.push(`${mentioned.map((id) => KNOWN_ITEMS[id].label).join(', ')}을(를) 먼저 챙기도록`);
  if (intensity) changes.push(intensity === 'low' ? '동작을 은은하게' : '동작을 확실하게');
  if (repeatIntervalMs) changes.push(`${repeatIntervalMs / 1000}초마다 다시 알려 주도록`);
  const summary = changes.length ? `${changes.join(', ')} 바꿨어요.` : '기본 설정을 그대로 제안드려요.';

  return { assistantMessage: `${summary} 직접 다듬기에서 더 바꿀 수 있어요.`, planInput };
}

export function createStubProvider(): PlanProvider {
  return { id: 'stub', propose: async (input) => propose(input) };
}
