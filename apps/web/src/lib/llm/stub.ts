import { DEFAULT_CONFIG, type ItemId, type ItemSlot, type LampConfig } from '@lamp/schema';
import type { PlanProvider, ProviderInput, ProviderOutput } from './types';

/** 스텁이 알아듣는 물건. 말한 물건만 받침판에 올린다(최대 3개). */
const KNOWN_ITEMS: Record<Exclude<ItemId, 'custom'>, { keywords: string[]; label: string; oledLabel: string }> = {
  wallet: { keywords: ['지갑', 'wallet'], label: '지갑', oledLabel: 'Wallet' },
  keys: { keywords: ['열쇠', '키', 'keys'], label: '열쇠', oledLabel: 'Keys' },
  umbrella: { keywords: ['우산', 'umbrella'], label: '우산', oledLabel: 'Umbrella' },
  earbuds: { keywords: ['에어팟', '이어폰', '이어버드', 'earbuds', 'airpods'], label: '에어팟', oledLabel: 'Earbuds' },
};
/** 설정도 없고 물건 언급도 없을 때의 되묻기. */
export const STUB_ASK_ITEMS = '어떤 물건을 자주 잊으시나요? 예: 지갑, 열쇠, 우산, 에어팟';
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
 * 사용자가 말한 물건만 받침판에 올린다(말한 순서 = 우선순위, switchIndex 0부터).
 * 아무 물건도 말하지 않았으면 기존 받침판을 그대로 둔다.
 */
function reorderItems(base: ItemSlot[], mentioned: Exclude<ItemId, 'custom'>[]): ItemSlot[] {
  if (!mentioned.length) return base;
  return mentioned.map((id, switchIndex) => {
    const existing = base.find((i) => i.id === id);
    const { label, oledLabel } = KNOWN_ITEMS[id];
    return { id, label: existing?.label ?? label, oledLabel: existing?.oledLabel ?? oledLabel, enabled: true, switchIndex: switchIndex as 0 | 1 | 2 };
  });
}

function propose({ messages, currentConfig }: ProviderInput): ProviderOutput {
  const last = [...messages].reverse().find((m) => m.role === 'user');
  const text = (last?.content ?? '').toLowerCase();

  const mentioned = mentionedIds(text).slice(0, 3);
  if (currentConfig === null && mentioned.length === 0) {
    return { assistantMessage: STUB_ASK_ITEMS, planInput: null };
  }
  // 설정이 없으면 동작·타이밍만 기본값을 기반으로 하고, 물건은 언급분으로만 채운다.
  const base: LampConfig = currentConfig ?? { ...DEFAULT_CONFIG, name: '내 설정' };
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
  if (mentioned.length === 1) changes.push(`${items[0].label} 알림을 준비했어요.`);
  else if (mentioned.length > 1) changes.push(`${items.map(item => item.label).join(' → ')} 순서로 준비했어요.`);
  if (intensity) changes.push(intensity === 'low' ? '램프가 작게 움직이도록 준비했어요.' : '램프가 또렷하게 움직이도록 준비했어요.');
  if (repeatIntervalMs) changes.push(`${repeatIntervalMs / 1000}초마다 다시 알려드릴게요.`);
  const summary = changes.length ? changes.join(' ') : '현재 설정을 먼저 확인해 주세요.';

  return { assistantMessage: `${summary} 아래 ‘이 설정 적용’을 누르면 저장돼요.`, planInput };
}

export function createStubProvider(): PlanProvider {
  return { id: 'stub', propose: async (input) => propose(input) };
}
