'use client';

import { useId } from 'react';

export interface SliderFieldProps {
  label: string;
  /** 접근성 이름. 없으면 label을 쓴다 (같은 라벨이 여러 카드에 있을 때 구분용). */
  ariaLabel?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** 값 옆에 보여 줄 텍스트 */
  display: string;
  onChange(next: number): void;
}

export function SliderField({ label, ariaLabel, value, min, max, step = 1, display, onChange }: SliderFieldProps) {
  const id = useId();
  const pct = max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-sm">
        <label htmlFor={id} className="font-medium text-ink">
          {label}
        </label>
        <span className="text-2xl font-semibold tracking-tight tabular-nums text-forest">
          {display}
        </span>
      </div>
      <input
        id={id}
        type="range"
        aria-label={ariaLabel ?? label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="lamp-slider min-h-[36px] w-full"
        style={{
          backgroundImage: `linear-gradient(to right, var(--color-accent) ${pct}%, var(--color-line) ${pct}%)`,
          backgroundSize: '100% 6px',
          backgroundRepeat: 'no-repeat',
          backgroundPosition: 'center',
        }}
      />
    </div>
  );
}
