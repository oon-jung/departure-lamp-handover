'use client';

export interface SegmentedProps<T extends string> {
  options: readonly { value: T; label: string }[];
  /** null이면 아무것도 선택되지 않은 상태 */
  value: T | null;
  onChange(next: T): void;
}

export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
  return (
    <div className="inline-flex gap-1 rounded-card bg-soft p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`min-h-[44px] rounded-card px-4 text-sm font-semibold transition ${
              on ? 'bg-accent text-surface ring-2 ring-ink' : 'text-ink hover:bg-surface'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
