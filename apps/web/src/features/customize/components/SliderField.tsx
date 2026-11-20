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
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-sm">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        <span className="font-semibold tabular-nums text-accent">{display}</span>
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
        className="min-h-[44px] w-full accent-accent"
      />
    </div>
  );
}
