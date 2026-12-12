'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { SITUATIONS } from '@lamp/schema';
import { ConfigPreview } from '@/features/simulate/components/ConfigPreview';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { SETUP_LINKS } from '@/lib/setupLinks';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';
import { INTENSITY_LABELS, MOTION_ACTION_LABELS, PATTERN_LABELS, SITUATION_LABELS } from '@/lib/labels';
import { LINK_PRIMARY, LINK_SECONDARY } from '@/components/ui/linkStyles';

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;

function Block({ title, links, children }: { title: string; links: { href: string; label: string }[]; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <div className="flex gap-2">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={LINK_SECONDARY}>
              {l.label}
            </Link>
          ))}
        </div>
      </div>
      {children}
    </Card>
  );
}

export function SettingsSummary({ readOnly = false }: { readOnly?: boolean } = {}) {
  const hydrated = useHydrated();
  const config = useLampStore((s) => s.config);
  if (!hydrated) return <div className="h-40 rounded-card bg-soft" />;
  if (config === null) {
    return (
      <EmptyState
        title="저장된 설정이 없어요"
        links={SETUP_LINKS}
      />
    );
  }
  const { behaviors, timing, calibration } = config;
  const editLinks = (links: { href: string; label: string }[]) => (readOnly ? [] : links);

  return (
    <div className="flex flex-col gap-4">
      {readOnly ? null : (
        <div>
          <h1 className="page-title">전체 설정 확인</h1>
          <p className="mt-1 text-muted">저장된 설정을 한눈에 확인해요.</p>
        </div>
      )}
      <div className={readOnly ? '' : 'grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]'}>
      <div className="grid gap-4 sm:grid-cols-2">
      <Block title="준비할 물건" links={editLinks([{ href: '/customize/items', label: '수정' }])}>
        <ol className="flex flex-col gap-1 text-sm">
          {config.items.map((it, i) => (
            <li key={it.switchIndex}>
              {`${i + 1}. ${it.label} · 받침판 ${it.switchIndex + 1} · ${it.enabled ? '알림 받기' : '알림 끔'}`}
            </li>
          ))}
        </ol>
      </Block>
      <Block title="알림 동작" links={editLinks([{ href: '/customize/detail?tab=alert', label: '수정' }])}>
        <ul className="flex flex-col gap-1 text-sm">
          {SITUATIONS.map((s) => (
            <li key={s}>
              {`${SITUATION_LABELS[s]}: ${MOTION_ACTION_LABELS[behaviors[s].motion]} · ${INTENSITY_LABELS[behaviors[s].intensity]}`}
            </li>
          ))}
        </ul>
      </Block>
      <Block title="조명" links={editLinks([{ href: '/customize/detail?tab=light', label: '수정' }])}>
        <ul className="flex flex-col gap-1 text-sm">
          <li>{`대기 밝기: ${config.idle.ledBrightness}%`}</li>
          {SITUATIONS.map((s) => (
            <li key={s}>
              {`${SITUATION_LABELS[s]}: ${behaviors[s].led.brightness}% · ${PATTERN_LABELS[behaviors[s].led.pattern]} · 화면에 이유 ${behaviors[s].showReasonOnOled ? '표시' : '숨김'}`}
            </li>
          ))}
        </ul>
      </Block>
      <Block
        title="속도와 방향"
        links={editLinks([
          { href: '/customize/detail?tab=speed', label: '속도 수정' },
          { href: '/customize/detail?tab=direction', label: '방향 수정' },
        ])}
      >
        <ul className="flex flex-col gap-1 text-sm">
          {SITUATIONS.map((s) => (
            <li key={s}>
              {`${SITUATION_LABELS[s]}: ${behaviors[s].repeat}회 · ${seconds(behaviors[s].durationMs)}`}
            </li>
          ))}
          <li>{`재알림 간격: ${seconds(timing.repeatIntervalMs)}`}</li>
          <li>{`받침판 방향: ${calibration.pan.slots.map((a) => `${a}°`).join(' / ')}`}</li>
          <li>{`사용자 방향 ${calibration.pan.user}° · 기본 자세 ${calibration.pan.rest}° / ${calibration.tilt.rest}° · 숙임 ${calibration.tilt.down}°`}</li>
        </ul>
      </Block>
      </div>
      {!readOnly && <ConfigPreview config={config} />}
      </div>
      {readOnly ? null : (
      <div className="flex flex-wrap justify-end gap-2">
        <Link href="/simulate" className={LINK_SECONDARY}>
          미리보기로
        </Link>
        <Link href="/apply" className={LINK_PRIMARY}>
          램프에 적용
        </Link>
      </div>
      )}
    </div>
  );
}
