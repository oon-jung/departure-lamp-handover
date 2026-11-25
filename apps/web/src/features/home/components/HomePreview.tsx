'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { LampState } from '@lamp/behavior-engine';
import { SCENARIOS, type ItemId, type LampConfig } from '@lamp/schema';
import { useTimelinePlayer } from '@/features/simulate/hooks/useTimelinePlayer';
import { STATE_LABELS } from '@/lib/labels';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';

const LampScene = dynamic(
  () => import('@/features/simulate/components/LampScene').then((m) => m.LampScene),
  {
    ssr: false,
    loading: () => <div className="h-60 rounded-card bg-soft lg:h-[420px]" />,
  },
);

export const HOME_CAPTIONS: Record<LampState, string> = {
  IDLE: '기다리고 있어요.',
  CHECKING: '확인하고 있어요.',
  MISSING: '두고 가는 물건을 알려 주고 있어요.',
  ALL_READY: '모두 챙겼어요.',
  DOOR_WARNING: '문이 열렸어요, 확인해 주세요.',
};

export function HomePreview() {
  const hydrated = useHydrated();
  const config = useLampStore((s) => s.config);
  if (!hydrated) return <div className="h-60 rounded-card bg-soft lg:h-[420px]" />;
  return config === null ? <EmptyPreview /> : <ConfiguredPreview config={config} />;
}

function EmptyPreview() {
  return (
    <div className="flex flex-col gap-3">
      <LampScene
        pan={90}
        tilt={90}
        led={0}
        remaining={[false, false, false]}
        doorOpen={false}
        itemLabels={['', '', '']}
        itemIds={[null, null, null]}
        oledText={null}
        interactive={false}
        overlay={
          <span className="rounded-card bg-surface px-3 py-1 text-sm font-semibold">
            설정 전 · 가상 미리보기
          </span>
        }
      />
      <p className="text-sm text-muted">설정하면 램프 동작을 미리 볼 수 있어요.</p>
    </div>
  );
}

function ConfiguredPreview({ config }: { config: LampConfig }) {
  const player = useTimelinePlayer(config, {
    initial: SCENARIOS.ITEM_MISSING_KEYS,
    loop: true,
  });

  const labels = [0, 1, 2].map(
    (i) => config.items.find((it) => it.switchIndex === i)?.label ?? '',
  ) as [string, string, string];
  const itemIds = [0, 1, 2].map(
    (i) => config.items.find((it) => it.switchIndex === i)?.id ?? null,
  ) as [ItemId | null, ItemId | null, ItemId | null];

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <LampScene
          pan={player.frame.pan}
          tilt={player.frame.tilt}
          led={player.frame.led}
          remaining={player.remaining}
          doorOpen={player.doorOpen}
          itemLabels={labels}
          itemIds={itemIds}
          oledText={player.frame.oledText}
          interactive={false}
          overlay={
            <span className="rounded-card bg-surface px-3 py-1 text-sm font-semibold">
              {STATE_LABELS[player.state]} · 가상 미리보기
            </span>
          }
        />
        <Link
          href="/simulate"
          aria-label="미리보기 확대"
          className="absolute top-4 right-4 z-10 flex h-11 w-11 items-center justify-center rounded-card border border-line bg-surface text-lg"
        >
          ⤢
        </Link>
      </div>
      <div>
        <p className="font-semibold">{HOME_CAPTIONS[player.state]}</p>
        <p className="text-sm text-muted">램프를 연결하면 실제 상태를 확인할 수 있어요.</p>
      </div>
    </div>
  );
}
