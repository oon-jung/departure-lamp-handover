'use client';

import dynamic from 'next/dynamic';
import type { ItemId, LampConfig, Situation } from '@lamp/schema';
import { INTENSITY_LABELS, MOTION_LABELS, PATTERN_LABELS } from '@/lib/labels';
import { selectEnabledItems } from '@/store/selectors';

const LampScene = dynamic(() => import('./LampScene').then((m) => m.LampScene), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-card bg-forest" />,
});

export function ConfigPreview({
  config,
  situation,
  heading = 'Current lamp',
  className = '',
  showDetails = true,
  pose,
}: {
  config: LampConfig;
  situation?: Situation;
  heading?: string;
  className?: string;
  showDetails?: boolean;
  pose?: { pan: number; tilt: number };
}) {
  const items = selectEnabledItems(config);
  const first = items[0];
  const behavior = situation ? config.behaviors[situation] : null;
  const pointing = behavior?.motion === 'pointing' && first;
  const pan =
    pose?.pan ??
    (pointing ? config.calibration.pan.slots[first.switchIndex] : config.calibration.pan.rest);
  const tilt =
    pose?.tilt ?? (pointing ? config.calibration.tilt.down : config.calibration.tilt.rest);
  const led = behavior?.led.brightness ?? config.idle.ledBrightness;
  const rows = behavior
    ? [
        ['현재 동작', MOTION_LABELS[behavior.motion]],
        ['밝기 · 패턴', `${led}% · ${PATTERN_LABELS[behavior.led.pattern]}`],
        ['반복', `${behavior.repeat}회`],
      ]
    : [
        ['안내 순서', items.map((i) => i.label).join(' → ') || '등록된 물건 없음'],
        ['움직임 스타일', INTENSITY_LABELS[config.behaviors.missingItem.intensity]],
        ['재알림', `${config.timing.repeatIntervalMs / 1000}초`],
      ];
  return (
    <aside aria-label="램프 미리보기" className={`min-w-0 ${className}`}>
      <p className="mb-4 text-xs text-faint">{heading}</p>
      <LampScene
        studio
        className="config-preview-scene"
        pan={pan}
        tilt={tilt}
        led={led}
        remaining={
          [0, 1, 2].map((i) => items.some((item) => item.switchIndex === i)) as [
            boolean,
            boolean,
            boolean,
          ]
        }
        doorOpen={false}
        itemLabels={
          [0, 1, 2].map(
            (i) => config.items.find((item) => item.switchIndex === i)?.label ?? '',
          ) as [string, string, string]
        }
        itemIds={
          [0, 1, 2].map((i) => config.items.find((item) => item.switchIndex === i)?.id ?? null) as [
            ItemId | null,
            ItemId | null,
            ItemId | null,
          ]
        }
        oledText={null}
        interactive={false}
        overlay={
          <span className="flex items-center gap-2 text-xs text-on-dark">
            <span className="h-2 w-2 rounded-full bg-gold shadow-[0_0_10px_var(--color-gold)]" />
            {behavior ? MOTION_LABELS[behavior.motion] : '대기'} · 밝기 {led}%
          </span>
        }
      />
      {showDetails && (
        <dl className="mt-5 divide-y divide-line border-t border-line text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 py-3">
              <dt className="shrink-0 text-muted">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </aside>
  );
}
