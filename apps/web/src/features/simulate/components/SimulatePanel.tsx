'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ItemId, LampConfig } from '@lamp/schema';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { configuredPreset } from '../lib/configuredPreset';
import { SlidersIcon } from '@/components/Icons';
import { Button } from '@/components/ui/Button';
import { GuardedLink } from '@/components/NavigationGuard';
import { Toggle } from '@/components/ui/Toggle';
import { INTENSITY_LABELS } from '@/lib/labels';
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
import { entryMotionAt } from '../lib/entryMotion';
import { SimulationDirection, type ManualPose } from './SimulationDirection';
import { ScenarioPicker } from './ScenarioPicker';

const LampScene = dynamic(() => import('./LampScene').then((m) => m.LampScene), {
  ssr: false,
  loading: () => <div className="h-60 animate-pulse rounded-card bg-soft lg:h-[420px]" />,
});

export function SimulatePanel({ previewProposal = false }: { previewProposal?: boolean } = {}) {
  const hydrated = useHydrated();
  const draft = useLampStore((s) => s.draft);
  const proposal = useLampStore((s) => s.proposal);
  if (!hydrated) return <div className="h-60 animate-pulse rounded-card bg-soft lg:h-[420px]" />;
  if (previewProposal) {
    return proposal ? <ConfiguredSimulate key="proposal" draft={proposal} previewProposal /> : (
      <EmptyState title="미리볼 추천 설정이 없어요" description="대화창에서 새 설정을 추천받거나 현재 설정을 확인하세요."
        links={[{href:'/chat', label:'대화창'}, {href:'/simulate', label:'현재 설정 보기'}]} />
    );
  }
  if (draft.items.length === 0) {
    if (proposal) {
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

function ConfiguredSimulate({ draft, previewProposal = false }: { draft: LampConfig; previewProposal?: boolean }) {
  // 튜토리얼 3단계는 화면을 열기만 해서는 끝나지 않는다. 재생·상황 버튼을 실제로 눌러야 한다.
  const markSimulateVisited = useLampStore((s) => s.markSimulateVisited);
  const saveDraft = useLampStore((s) => s.saveDraft);
  const dirty = useLampStore(selectIsDirty);
  const router = useRouter();
  const accept = useLampStore(s => s.acceptProposal);
  const updateDraft = useLampStore(s => s.updateDraft);
  const setProposal = useLampStore(s => s.setProposal);
  const initial = useMemo(() => {
    if (!previewProposal) return undefined;
    const active = draft.items.filter(item => item.enabled);
    return configuredPreset(active.length ? 'ITEM_MISSING_KEYS' : 'ALL_PACKED', active, active[0]);
  }, [previewProposal, draft.items]);
  const player = useTimelinePlayer(draft, { initial });
  function save() {
    if (previewProposal) {
      accept();
      router.replace('/simulate');
    } else saveDraft();
  }
  const saveLabel = previewProposal ? '이 설정 적용' : '설정 저장';
  const [zoomed, setZoomed] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);

  const [manual, setManual] = useState<ManualPose | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!zoomed) return;
    const panel = stage.current;
    if (panel?.showPopover) {
      panel.popover = 'manual';
      panel.showPopover();
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') setZoomed(false);
    }
    document.addEventListener('keydown', escape);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', escape);
      if (panel?.hidePopover) {
        panel.hidePopover();
        panel.removeAttribute('popover');
      }
    };
  }, [zoomed]);

  const activeItems = draft.items.filter((item) => item.enabled);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const testItem = activeItems.find(item => item.switchIndex === selectedSlot) ?? activeItems[0];
  const labels = [0, 1, 2].map(
    (i) => draft.items.find((it) => it.switchIndex === i)?.label ?? '',
  ) as [string, string, string];
  const itemIds = [0, 1, 2].map(
    (i) => draft.items.find((it) => it.switchIndex === i)?.id ?? null,
  ) as [ItemId | null, ItemId | null, ItemId | null];

  return (
    <div className="flex flex-col gap-6">
      <div
        data-tutorial="sim-stage"
        ref={stage}
        role={zoomed ? 'dialog' : undefined}
        aria-label={zoomed ? '시뮬레이션 확대' : undefined}
        className={
          zoomed ? 'sim-expanded' : 'simulation-layout grid items-stretch gap-5 lg:grid-cols-[minmax(0,1fr)_300px]'
        }
      >
        <div className="sim-view relative flex min-w-0 flex-col gap-3">
          <LampScene
            entryMotion={entryMotionAt(player.scenario, player.tMs)}
            pan={manual?.pan ?? player.frame.pan}
            tilt={manual?.tilt ?? player.frame.tilt}
            led={player.frame.led}
            remaining={player.remaining}
            doorOpen={player.doorOpen}
            itemLabels={labels}
            itemIds={itemIds}
            oledText={player.frame.oledText}
            wide
            className="simulation-scene"
            autoRotate={autoRotate}
            overlay={
              <span className="inline-flex items-center gap-2 rounded-full border border-line/80 bg-surface/90 px-3 py-1 text-xs font-semibold whitespace-nowrap shadow-xs backdrop-blur-xs">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${player.playing ? 'animate-pulse bg-accent' : 'bg-muted/60'}`}
                />
                {STATE_LABELS[player.state]} · {previewProposal ? '추천 설정 미리보기' : '가상 미리보기'}
              </span>
            }
          />
          {showTechnical && <dl aria-label="기술 정보" className="absolute top-16 right-4 z-10 w-44 rounded-lg bg-forest/90 p-4 text-xs text-on-dark-muted">
            {[['좌우 각도', `${Math.round(player.frame.pan)}°`], ['위아래 각도', `${Math.round(player.frame.tilt)}°`], ['조명 밝기', `${Math.round(player.frame.led)}%`], ['현재 동작', STATE_LABELS[player.state]], ['테스트 물건', testItem?.label ?? '없음']].map(([label, value]) => <div key={label} className="flex justify-between gap-2 py-1"><dt>{label}</dt><dd className="text-right text-gold">{value}</dd></div>)}
          </dl>}
          <PlayerControls
            playing={player.playing}
            tMs={player.tMs}
            endMs={player.timeline.endMs}
            state={player.state}
            onToggle={() => {
              markSimulateVisited();
              setManual(null);
              player.toggle();
            }}
            onSeek={(t) => {
              setManual(null);
              player.seek(t);
            }}
            zoomed={zoomed}
            onZoom={() => setZoomed((z) => !z)}
            autoRotate={autoRotate}
            onRotate={() => setAutoRotate((r) => !r)}
          />
        </div>
        <div className="sim-side flex min-w-0 flex-col gap-4 rounded-card border border-line bg-surface p-5">
          <Card className="flex flex-col gap-3 rounded-none border-0 p-0">
            <div>
              <h2 className="text-lg font-bold tracking-tight">상황 테스트</h2>
              <p className="mt-0.5 text-xs text-muted">
                버튼을 눌러 실제 현관 상황을 재현해 보세요.
              </p>
            </div>
            {activeItems.length > 1 && (
              <label className="flex items-center gap-3 text-sm font-medium">
                테스트할 물건
                <select className="min-h-10 rounded-card border border-line bg-surface px-3"
                  value={testItem.switchIndex} onChange={e => setSelectedSlot(Number(e.target.value))}>
                  {activeItems.map(item => <option key={item.switchIndex} value={item.switchIndex}>{item.label}</option>)}
                </select>
              </label>
            )}
            <ScenarioButtons
              itemLabel={testItem?.label}
              onPress={(id) => {
                setManual(null);
                if (id === 'reset') {
                  player.reset();
                  return;
                }
                markSimulateVisited();
                player.inject(id, testItem?.switchIndex);
              }}
            />
          </Card>
          <details className="border-t border-line pt-3"><summary className="min-h-11 cursor-pointer text-sm font-semibold">프리셋 재생</summary>
          <Card className="flex flex-col gap-3 rounded-none border-0 p-0">
            <div>
              <h2 className="sr-only">프리셋 재생</h2>
              <p className="mt-0.5 text-xs text-muted">준비된 시나리오 전체 흐름을 재생합니다.</p>
            </div>
            <ScenarioPicker
              items={activeItems}
              target={testItem}
              loaded={player.isSandbox ? null : player.scenario.label}
              onPlay={(id) => {
                markSimulateVisited();
                setManual(null);
                player.loadScenario(id);
              }}
            />
          </Card>
          </details>
          <dl className="divide-y divide-line border-t border-line text-xs"><div className="flex justify-between gap-3 py-3"><dt className="text-muted">안내 순서</dt><dd className="text-right">{activeItems.map(i => i.label).join(' → ') || '알림 끔'}</dd></div><div className="flex justify-between gap-3 py-3"><dt className="text-muted">움직임</dt><dd>{INTENSITY_LABELS[draft.behaviors.missingItem.intensity]}</dd></div><div className="flex justify-between gap-3 py-3"><dt className="text-muted">재알림</dt><dd>{draft.timing.repeatIntervalMs / 1000}초 · {draft.behaviors.missingItem.repeat}회</dd></div></dl>
          <div className="flex items-center justify-between gap-3 text-sm"><span>기술 정보 표시</span><Toggle checked={showTechnical} onChange={setShowTechnical} label="기술 정보 표시" /></div>
          {zoomed && (
            <SimulationDirection draft={draft} update={previewProposal ? patch => setProposal(patch(draft), useLampStore.getState().proposalQuote) : updateDraft}
              save={save} dirty={previewProposal || dirty} saveLabel={saveLabel}
              onPreview={(pose) => {
                player.pause();
                setManual(pose);
              }}
            />
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line/80 pt-4">
        <GuardedLink
          href={previewProposal ? '/chat' : '/customize'}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-card border border-line bg-surface px-4 text-sm font-semibold text-ink shadow-2xs transition hover:border-accent/40 hover:bg-soft/60"
        >
          <SlidersIcon size={15} className="text-muted" />
          {previewProposal ? '대화로 수정' : '설정 수정'}
        </GuardedLink>
        <Button variant="primary" disabled={!previewProposal && !dirty} onClick={save}>
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
