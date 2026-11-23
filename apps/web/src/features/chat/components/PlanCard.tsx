import Link from 'next/link';
import type { LampConfig } from '@lamp/schema';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { INTENSITY_LABELS } from '@/lib/labels';
import { selectEnabledItems } from '@/store/selectors';

export interface PlanCardProps {
  config: LampConfig;
  quote?: string;
  onAccept(): void;
}

export function PlanCard({ config, quote, onAccept }: PlanCardProps) {
  const rows: [string, string][] = [
    [
      '안내 순서',
      selectEnabledItems(config)
        .map((i) => i.label)
        .join(' → '),
    ],
    ['움직임', INTENSITY_LABELS[config.behaviors.missingItem.intensity]],
    ['재알림', `${config.timing.repeatIntervalMs / 1000}초 후`],
  ];
  return (
    <Card data-tutorial="proposal-card" className="flex flex-col gap-4">
      {quote ? <p className="rounded-card bg-soft p-3 text-sm text-muted">“{quote}”</p> : null}
      <dl className="flex flex-col gap-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b border-line pb-2">
            <dt className="text-muted">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <Link
        href="/simulate"
        className="inline-flex min-h-11 items-center text-sm text-accent underline"
      >
        미리보기에서 확인
      </Link>
      <p className="text-sm text-muted">확인 후 적용하면 설정에 저장됩니다.</p>
      <Button
        variant="primary"
        className="w-full"
        data-tutorial="proposal-apply"
        onClick={onAccept}
      >
        이 설정 적용
      </Button>
    </Card>
  );
}
