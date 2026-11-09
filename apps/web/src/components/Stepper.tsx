export type StepRoute = 'chat' | 'customize' | 'simulate' | 'apply';

const STEPS: { label: string; route: StepRoute }[] = [
  { label: 'AI 대화', route: 'chat' },
  { label: '설정 제안', route: 'chat' },
  { label: '커스터마이즈', route: 'customize' },
  { label: '시뮬레이션', route: 'simulate' },
  { label: '재시뮬레이션', route: 'simulate' },
  { label: '램프 적용', route: 'apply' },
  { label: '실물 동작', route: 'apply' },
];

export function Stepper({ current }: { current: StepRoute }) {
  return (
    <ol className="flex flex-wrap gap-2 text-sm" aria-label="진행 단계">
      {STEPS.map((step, i) => {
        const active = step.route === current;
        // two steps share a route: only the first of the current group is the current step
        const first = active && STEPS.findIndex((s) => s.route === current) === i;
        return (
          <li
            key={step.label}
            aria-current={first ? 'step' : undefined}
            className={`rounded-full border px-3 py-1 ${
              active ? 'border-amber-500 bg-amber-100 font-semibold text-amber-900' : 'border-zinc-300 text-zinc-500'
            }`}
          >
            {i + 1}. {step.label}
          </li>
        );
      })}
    </ol>
  );
}
