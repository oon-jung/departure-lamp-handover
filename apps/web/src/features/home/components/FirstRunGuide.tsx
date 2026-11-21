'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LINK_SECONDARY } from '@/components/ui/linkStyles';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';
import { TUTORIAL_STEPS, tutorialDone, tutorialVisible } from '../lib/tutorialSteps';

export function FirstRunGuide() {
  const hydrated = useHydrated();
  const messages = useLampStore((s) => s.messages);
  const config = useLampStore((s) => s.config);
  const tutorial = useLampStore((s) => s.tutorial);
  const dismissTutorial = useLampStore((s) => s.dismissTutorial);

  const input = { messages, config, tutorial };
  if (!hydrated || !tutorialVisible(input)) return null;

  const done = tutorialDone(input);
  const currentId = TUTORIAL_STEPS.find((s) => !done[s.id])?.id;

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-bold">처음 오셨네요. 네 단계면 끝나요</h2>
      <ol className="flex flex-col gap-3">
        {TUTORIAL_STEPS.map((step, i) => {
          const isCurrent = step.id === currentId;
          return (
            <li
              key={step.id}
              aria-current={isCurrent ? 'step' : undefined}
              className={`flex flex-wrap items-center gap-3 rounded-card px-3 py-2 ${isCurrent ? 'bg-soft' : ''}`}
            >
              <span
                aria-hidden="true"
                className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${done[step.id] ? 'bg-accent text-surface' : 'border border-line'}`}
              >
                {done[step.id] ? '✓' : i + 1}
              </span>
              <span className={`flex-1 text-sm ${done[step.id] ? 'text-muted' : 'font-semibold'}`}>
                {step.title}
              </span>
              {isCurrent ? (
                <Link href={step.href} className={LINK_SECONDARY}>
                  {step.action}
                </Link>
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="flex justify-end">
        <Button variant="ghost" onClick={dismissTutorial}>
          건너뛰기
        </Button>
      </div>
    </Card>
  );
}

export function TutorialRestart() {
  const hydrated = useHydrated();
  const messages = useLampStore((s) => s.messages);
  const config = useLampStore((s) => s.config);
  const tutorial = useLampStore((s) => s.tutorial);
  const restartTutorial = useLampStore((s) => s.restartTutorial);

  if (!hydrated || tutorialVisible({ messages, config, tutorial })) return null;

  return (
    <div className="flex justify-center">
      <Button variant="ghost" className="text-muted" onClick={restartTutorial}>
        튜토리얼 다시 보기
      </Button>
    </div>
  );
}
