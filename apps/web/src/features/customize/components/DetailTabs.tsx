'use client';

import { useState } from 'react';
import type { Situation } from '@lamp/schema';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLampStore } from '@/store/useLampStore';
import { ConfigPreview } from '@/features/simulate/components/ConfigPreview';
import { AlertBehaviorTab } from './AlertBehaviorTab';
import { DirectionTab } from './DirectionTab';
import { LightTab } from './LightTab';
import { SaveBar } from './SaveBar';
import { SpeedRepeatTab } from './SpeedRepeatTab';

const TABS = [
  { id: 'alert', label: '알림 동작' },
  { id: 'light', label: '조명' },
  { id: 'speed', label: '속도와 반복' },
  { id: 'direction', label: '물건 방향' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function parseTab(raw: string | null): TabId {
  return TABS.find((t) => t.id === raw)?.id ?? 'alert';
}

export function DetailTabs() {
  const router = useRouter();
  const tab = parseTab(useSearchParams().get('tab'));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="page-title">세부 설정</h1>
        <p className="mt-2 text-[15px] text-muted">알림을 받을 상황과 움직임 설정</p>
      </div>
      <div
        role="tablist"
        aria-label="세부 설정"
        className="inline-flex w-fit flex-wrap gap-1 rounded-lg bg-soft/55 p-1"
      >
        {TABS.map((t) => {
          const on = t.id === tab;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={on}
              aria-controls="detail-panel"
              onClick={() => router.replace(`/customize/detail?tab=${t.id}`, { scroll: false })}
              className={`min-h-[40px] cursor-pointer rounded-lg px-4 text-sm font-semibold transition duration-150 ${
                on
                  ? 'bg-surface text-forest shadow-xs'
                  : 'text-muted hover:bg-soft/60 hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <DetailContent key={tab} tab={tab} />
      <SaveBar />
    </div>
  );
}

function DetailContent({ tab }: { tab: TabId }) {
  const draft = useLampStore((s) => s.draft);
  const [directionPose, setDirectionPose] = useState<{ pan: number; tilt: number } | undefined>();
  const [lighting, setLighting] = useState<Situation | undefined>('missingItem');
  return (
    <div className="detail-layout">
      <div
        role="tabpanel"
        id="detail-panel"
        aria-labelledby={`tab-${tab}`}
        className="animate-fade-up"
      >
        {tab === 'alert' && <AlertBehaviorTab />}
        {tab === 'light' && <LightTab onSelect={setLighting} />}
        {tab === 'speed' && <SpeedRepeatTab />}
        {tab === 'direction' && <DirectionTab onPreview={setDirectionPose} />}
      </div>
      <ConfigPreview
        config={draft}
        heading="Lamp response"
        pose={
          tab === 'direction'
            ? (directionPose ?? {
                pan: draft.calibration.pan.slots[0],
                tilt: draft.calibration.tilt.down,
              })
            : undefined
        }
        situation={tab === 'light' ? lighting : 'missingItem'}
      />
    </div>
  );
}
