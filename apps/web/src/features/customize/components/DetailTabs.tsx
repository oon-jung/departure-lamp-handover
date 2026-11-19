'use client';

import { useRouter, useSearchParams } from 'next/navigation';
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
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">세부 설정</h1>
        <p className="mt-1 text-muted">알림을 받을 상황과 움직임 설정</p>
      </div>
      <div role="tablist" aria-label="세부 설정" className="flex flex-wrap gap-1 border-b border-line">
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
              className={`min-h-[44px] px-4 text-sm font-semibold ${
                on ? 'border-b-2 border-accent text-accent' : 'text-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id="detail-panel" aria-labelledby={`tab-${tab}`}>
        {tab === 'alert' && <AlertBehaviorTab />}
        {tab === 'light' && <LightTab />}
        {tab === 'speed' && <SpeedRepeatTab />}
        {tab === 'direction' && <DirectionTab />}
      </div>
      <SaveBar />
    </div>
  );
}
