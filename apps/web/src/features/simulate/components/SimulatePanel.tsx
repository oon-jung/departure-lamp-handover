'use client';

import { useState } from 'react';
import type { ItemId, LampConfig } from '@lamp/schema';
import dynamic from 'next/dynamic';
import { Button } from '@/components/ui/Button';
import { GuardedLink } from '@/components/NavigationGuard';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { STATE_LABELS } from '@/lib/labels';
import { SETUP_LINKS } from '@/lib/setupLinks';
import { useHydrated } from '@/store/useHydrated';
import { selectIsDirty } from '@/store/selectors';
import { useLampStore } from '@/store/useLampStore';
import { useTimelinePlayer } from '../hooks/useTimelinePlayer';
import { PlayerControls } from './PlayerControls';
import { ScenarioButtons } from './ScenarioButtons';
import { ScenarioPicker } from './ScenarioPicker';

const LampScene = dynamic(() => import('./LampScene').then((m) => m.LampScene), {
  ssr: false,
  loading: () => <div className="h-60 rounded-card bg-soft lg:h-[420px]" />,
});

export function SimulatePanel() {
  const hydrated = useHydrated();
  const draft = useLampStore((s) => s.draft);
  const hasProposal = useLampStore((s) => s.proposal !== null);
  if (!hydrated) return <div className="h-60 rounded-card bg-soft lg:h-[420px]" />;
  if (draft.items.length === 0) {
    if (hasProposal) {
      return (
        <EmptyState
          title="추천 설정을 먼저 적용해 주세요"
          description="대화창에서 '이 설정 적용'을 누르면 여기서 동작을 볼 수 있어요."
          links={[{ href: '/chat', label: '추천 보기' }]}
        />
      );
    }
    return (
      <EmptyState
        title="먼저 설정을 만들어 주세요"
        description="물건을 정하면 램프 동작을 미리 볼 수 있어요."
        links={SETUP_LINKS}
      />
    );
  }
  return <ConfiguredSimulate draft={draft} />;
}

function ConfiguredSimulate({ draft }: { draft: LampConfig }) {
  // 튜토리얼 3단계는 화면을 열기만 해서는 끝나지 않는다. 재생·상황 버튼을 실제로 눌러야 한다.
  const markSimulateVisited = useLampStore((s) => s.markSimulateVisited);
  const saveDraft = useLampStore((s) => s.saveDraft);
  const dirty = useLampStore(selectIsDirty);
  const player = useTimelinePlayer(draft);
  const [zoomed, setZoomed] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);

  const labels = [0, 1, 2].map(
    (i) => draft.items.find((it) => it.switchIndex === i)?.label ?? '',
  ) as [string, string, string];
  const itemIds = [0, 1, 2].map(
    (i) => draft.items.find((it) => it.switchIndex === i)?.id ?? null,
  ) as [ItemId | null, ItemId | null, ItemId | null];

  return (
    <div className="flex flex-col gap-6">
      <div data-tutorial="sim-stage" className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-4">
          <LampScene
            pan={player.frame.pan}
            tilt={player.frame.tilt}
            led={player.frame.led}
            remaining={player.remaining}
            doorOpen={player.doorOpen}
            itemLabels={labels}
            itemIds={itemIds}
            oledText={player.frame.oledText}
            zoomed={zoomed}
            autoRotate={autoRotate}
            overlay={
              <span className="inline-block whitespace-nowrap rounded-card bg-surface px-3 py-1 text-sm font-semibold">
                {STATE_LABELS[player.state]} · 가상 미리보기
              </span>
            }
          />
          <PlayerControls
            playing={player.playing}
            tMs={player.tMs}
            endMs={player.timeline.endMs}
            state={player.state}
            onToggle={() => {
              markSimulateVisited();
              player.toggle();
            }}
            zoomed={zoomed}
            onZoom={() => setZoomed((z) => !z)}
            autoRotate={autoRotate}
            onRotate={() => setAutoRotate((r) => !r)}
          />
        </div>
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3">
            <h2 className="text-xl font-bold">상황 테스트</h2>
            <ScenarioButtons
              onPress={(id) => {
                if (id === 'reset') {
                  player.reset();
                  return;
                }
                markSimulateVisited();
                player.inject(id);
              }}
            />
          </Card>
          <Card className="flex flex-col gap-3">
            <h2 className="text-xl font-bold">프리셋 재생</h2>
            <ScenarioPicker
              value={player.isSandbox ? null : player.scenario.id}
              onPlay={(id) => {
                markSimulateVisited();
                player.loadScenario(id);
              }}
            />
          </Card>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <GuardedLink
          href="/customize"
          className="inline-flex min-h-11 items-center justify-center rounded-card border border-line bg-surface px-4 text-sm font-semibold text-ink transition hover:bg-soft"
        >
          설정 수정
        </GuardedLink>
        <Button variant="primary" disabled={!dirty} onClick={saveDraft}>
          설정 저장
        </Button>
      </div>
    </div>
  );
}
