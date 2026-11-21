'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';
import { currentTutorialStep, TUTORIAL_STEPS, tutorialVisible } from '../lib/tutorialSteps';

export const WELCOME_TITLE = '처음 오셨네요';

/** 코치 카드가 떠 있는가. AppShell이 본문 아래 여백을 두어 카드가 버튼을 가리지 않게 한다. */
export function useTutorialCoachActive(): boolean {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const dismissed = useLampStore((s) => s.tutorial.dismissed);
  const started = useLampStore((s) => s.tutorial.started);
  return hydrated && !dismissed && started && !pathname.startsWith('/login');
}
export const DONE_TITLE = '네 단계를 모두 마쳤어요';

/**
 * 모든 화면 위에 떠 있는 튜토리얼.
 * 1) 처음 들어오면 환영 팝업(모달) → "시작하기".
 * 2) 이후 화면 아래에 코치 카드가 따라다니며 지금 할 행동 하나만 보여 준다. "다음" 버튼은 없다:
 *    사용자가 그 행동을 실제로 해야(추천 도착·적용·재생·전송) 다음 단계로 넘어간다.
 * 3) 네 단계가 끝나면 완료 카드 → "닫기".
 */
export function TutorialCoach() {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const router = useRouter();
  const config = useLampStore((s) => s.config);
  const proposal = useLampStore((s) => s.proposal);
  const tutorial = useLampStore((s) => s.tutorial);
  const startTutorial = useLampStore((s) => s.startTutorial);
  const dismissTutorial = useLampStore((s) => s.dismissTutorial);

  const input = { config, proposal, tutorial };
  if (!hydrated || !tutorialVisible(input) || pathname.startsWith('/login')) return null;

  if (!tutorial.started) {
    return (
      <Dialog open title={WELCOME_TITLE} onClose={dismissTutorial}>
        <p className="text-sm text-muted">
          램프가 챙길 물건을 기억하려면 네 단계가 필요해요. 한 단계씩 직접 해 보면서 넘어가요.
        </p>
        <ol className="my-4 flex flex-col gap-2 text-sm">
          {TUTORIAL_STEPS.map((step, i) => (
            <li key={step.id} className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line text-xs font-bold"
              >
                {i + 1}
              </span>
              {step.title}
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-2">
          <Button
            variant="primary"
            onClick={() => {
              startTutorial();
              router.push(TUTORIAL_STEPS[0].href);
            }}
          >
            시작하기
          </Button>
          <Button variant="ghost" onClick={dismissTutorial}>
            건너뛰기
          </Button>
        </div>
      </Dialog>
    );
  }

  const step = currentTutorialStep(input);
  const index = step ? TUTORIAL_STEPS.indexOf(step) : TUTORIAL_STEPS.length;
  const onTargetPage = step ? pathname === step.href : true;

  return (
    <aside
      role="dialog"
      aria-label="튜토리얼"
      aria-live="polite"
      className="fixed inset-x-4 bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] z-20 flex flex-col gap-3 rounded-card border border-accent bg-surface p-4 shadow-lg lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-96"
    >
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <span>
          {step ? (
            <>
              <span aria-hidden="true" className="mr-1 inline-block h-2 w-2 animate-pulse rounded-full bg-accent" />
              튜토리얼 {index + 1} / {TUTORIAL_STEPS.length}
            </>
          ) : (
            `튜토리얼 ${TUTORIAL_STEPS.length} / ${TUTORIAL_STEPS.length}`
          )}
        </span>
        {step ? (
          <button type="button" className="underline-offset-2 hover:underline" onClick={dismissTutorial}>
            건너뛰기
          </button>
        ) : null}
      </div>
      {step ? (
        <>
          <h2 className="text-base font-bold">{step.title}</h2>
          <p className="text-sm text-muted">{step.instruction}</p>
          <div className="flex flex-wrap justify-end gap-2">
            {step.id === 'apply' ? (
              <Button variant="ghost" onClick={dismissTutorial}>
                여기서 마치기
              </Button>
            ) : null}
            {!onTargetPage ? (
              <Button variant="primary" onClick={() => router.push(step.href)}>
                {step.action}
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <h2 className="text-base font-bold">{DONE_TITLE}</h2>
          <p className="text-sm text-muted">이제 램프가 챙길 물건을 기억해요. 설정은 언제든 대화나 직접 설정에서 바꿀 수 있어요.</p>
          <div className="flex justify-end">
            <Button variant="primary" onClick={dismissTutorial}>
              닫기
            </Button>
          </div>
        </>
      )}
    </aside>
  );
}

/** 튜토리얼을 건너뛰었거나 끝낸 뒤에만 보이는 "다시 보기". */
export function TutorialRestart() {
  const hydrated = useHydrated();
  const dismissed = useLampStore((s) => s.tutorial.dismissed);
  const restartTutorial = useLampStore((s) => s.restartTutorial);

  if (!hydrated || !dismissed) return null;

  return (
    <div className="flex justify-center">
      <Button variant="ghost" className="text-muted" onClick={restartTutorial}>
        튜토리얼 다시 보기
      </Button>
    </div>
  );
}
