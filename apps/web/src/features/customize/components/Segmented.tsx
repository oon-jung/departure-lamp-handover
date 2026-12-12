'use client';

export interface SegmentedProps<T extends string> {
  options: readonly { value: T; label: string }[];
  /** null이면 아무것도 선택되지 않은 상태 */
  value: T | null;
  onChange(next: T): void;
}

export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-card bg-soft/55 p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`min-h-[40px] cursor-pointer rounded-lg px-4 text-sm font-semibold transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 ${
              on
                ? 'bg-surface text-forest shadow-xs'
                : 'text-muted hover:bg-surface/80 hover:text-ink'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
