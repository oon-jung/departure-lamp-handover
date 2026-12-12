'use client';

import { useMemo } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { LampState } from '@lamp/behavior-engine';
import { type ItemId, type LampConfig } from '@lamp/schema';
import { ItemsCard } from './ItemsCard';
import { ExpandIcon } from '@/components/Icons';
import { configuredPreset } from '@/features/simulate/lib/configuredPreset';
import { useTimelinePlayer } from '@/features/simulate/hooks/useTimelinePlayer';
import { STATE_LABELS } from '@/lib/labels';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';

const LampScene = dynamic(
  () => import('@/features/simulate/components/LampScene').then((m) => m.LampScene),
  {
    ssr: false,
    loading: () => <div className="h-60 animate-pulse rounded-card bg-soft lg:h-[420px]" />,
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
  if (!hydrated) return <div className="h-60 animate-pulse rounded-card bg-soft lg:h-[420px]" />;
  return config === null ? <EmptyPreview /> : <ConfiguredPreview config={config} />;
}

function EmptyPreview() {
  return (
    <div className="home-stage relative overflow-hidden rounded-xl bg-forest">
      <LampScene
        className="home-lamp-scene"
        studio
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
          <span className="inline-flex items-center gap-2 rounded-lg bg-forest/80 px-3 py-1.5 text-xs font-medium text-on-dark">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sage" />
            설정 전 · 가상 미리보기
          </span>
        }
      />
      <div className="home-stage-caption"><p className="text-xl font-bold">기다리고 있어요.</p><p className="mt-1 text-xs text-on-dark-muted">설정하면 램프 동작을 미리 볼 수 있어요.</p></div>
      <div className="home-stage-items"><ItemsCard /></div>
    </div>
  );
}

function ConfiguredPreview({ config }: { config: LampConfig }) {
  const initial = useMemo(() => {
    const active = config.items.filter(item => item.enabled);
    return configuredPreset(active.length ? 'ITEM_MISSING_KEYS' : 'ALL_PACKED', active, active[0]);
  }, [config.items]);
  const player = useTimelinePlayer(config, {
    initial,
    loop: true,
  });

  const labels = [0, 1, 2].map(
    (i) => config.items.find((it) => it.switchIndex === i)?.label ?? '',
  ) as [string, string, string];
  const itemIds = [0, 1, 2].map(
    (i) => config.items.find((it) => it.switchIndex === i)?.id ?? null,
  ) as [ItemId | null, ItemId | null, ItemId | null];

  return (
    <div className="home-stage relative overflow-hidden rounded-xl bg-forest">
      <div className="relative">
        <LampScene
          className="home-lamp-scene"
        studio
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
            <span className="inline-flex items-center gap-2 rounded-lg bg-forest/80 px-3 py-1.5 text-xs font-medium text-on-dark">
              <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-gold" />
              {STATE_LABELS[player.state]} · 가상 미리보기
            </span>
          }
        />
        <Link
          href="/simulate"
          aria-label="미리보기 확대"
          className="home-stage-expand absolute top-5 z-10 flex h-11 w-11 items-center justify-center rounded-lg border border-on-dark/25 bg-forest/60 text-on-dark-muted transition hover:bg-accent"
        >
          <ExpandIcon size={17} />
        </Link>
      </div>
      <div className="home-stage-caption">
        <p className="text-xl font-bold text-on-dark">{HOME_CAPTIONS[player.state]}</p>
        <p className="text-xs text-on-dark-muted">램프를 연결하면 실제 상태를 확인할 수 있어요.</p>
      </div>
      <div className="home-stage-items"><ItemsCard /></div>
    </div>
  );
}
