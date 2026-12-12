'use client';

import Link from 'next/link';
import type { LampConfig } from '@lamp/schema';
import { Button } from '@/components/ui/Button';
import { INTENSITY_LABELS } from '@/lib/labels';
import { selectEnabledItems } from '@/store/selectors';
import { useLampStore } from '@/store/useLampStore';
import { ConfigPreview } from '@/features/simulate/components/ConfigPreview';

export interface PlanCardProps {
  config: LampConfig;
  quote?: string;
  onAccept(): void;
}

function values(config: LampConfig): string[] {
  return [
    selectEnabledItems(config)
      .map((i) => i.label)
      .join(' → ') || '등록된 물건 없음',
    INTENSITY_LABELS[config.behaviors.missingItem.intensity],
    `${config.timing.repeatIntervalMs / 1000}초 후`,
  ];
}

export function PlanCard({ config, quote, onAccept }: PlanCardProps) {
  const current = useLampStore((s) => s.config);
  const suggested = values(config);
  const previous = current ? values(current) : ['설정 전', '설정 전', '설정 전'];
  return (
    <section
      data-tutorial="proposal-card"
      className="animate-fade-up flex min-w-0 flex-1 flex-col gap-6"
    >
      {quote && <p className="border-l-2 border-gold pl-3 text-[15px] font-medium">“{quote}”</p>}
      <div className="grid min-w-0 items-start gap-6 min-[1400px]:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <table className="w-full table-fixed text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs font-normal text-faint">
                <th className="w-[27%] pb-3 font-normal">항목</th>
                <th className="pb-3 font-normal">현재</th>
                <th className="pb-3 font-normal">바꿀 설정</th>
              </tr>
            </thead>
            <tbody>
              {['안내 순서', '움직임', '재알림'].map((label, index) => (
                <tr key={label} className="border-b border-line">
                  <th className="py-4 pr-2 align-top font-normal text-muted">{label}</th>
                  <td className="break-words py-4 pr-3 align-top text-xs text-faint">
                    {previous[index]}
                  </td>
                  <td className="break-words py-4 align-top font-medium text-forest">
                    {suggested[index]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ConfigPreview
          config={config}
          situation="missingItem"
          showDetails={false}
          heading="추천 설정 미리보기"
        />
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <p className="text-xs text-muted">확인 후 적용하면 설정에 저장됩니다.</p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/simulate?source=proposal"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-3 text-sm text-accent transition hover:bg-soft"
          >
            미리보기에서 확인
          </Link>
          <Button data-tutorial="proposal-apply" onClick={onAccept}>
            이 설정 적용
          </Button>
        </div>
      </div>
    </section>
  );
}
