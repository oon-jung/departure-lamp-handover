'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';
import {
  currentTutorialStep,
  navTarget,
  TUTORIAL_STEPS,
  tutorialVisible,
  type TutorialStep,
} from '../lib/tutorialSteps';
import { TutorialSpotlight, useTutorialTarget } from './TutorialSpotlight';

export const WELCOME_TITLE = '처음 오셨네요';
export const DONE_TITLE = '네 단계를 모두 마쳤어요';

/**
 * 모든 화면 위에 떠 있는 게임식 튜토리얼.
 * 1) 처음 들어오면 환영 팝업(모달) → "시작하기".
 * 2) 이후 화면 전체를 어둡게 가리고, 지금 눌러야 할 곳(입력창·추천 카드·미리보기·메뉴 링크)만 밝게 비춘다.
 *    카드는 화면 중앙에 뜨고 "다음" 버튼은 없다: 그 행동을 실제로 해야(추천 도착·적용·재생·전송) 다음 단계로 넘어간다.
 * 3) 네 단계가 끝나면 완료 카드 → "닫기".
 */
export function TutorialCoach() {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const config = useLampStore((s) => s.config);
  const proposal = useLampStore((s) => s.proposal);
  const tutorial = useLampStore((s) => s.tutorial);
  const startTutorial = useLampStore((s) => s.startTutorial);
  const dismissTutorial = useLampStore((s) => s.dismissTutorial);
  const router = useRouter();

  const input = { config, proposal, tutorial };
  if (!hydrated || !tutorialVisible(input) || pathname.startsWith('/login')) return null;

  if (!tutorial.started) {
    return (
      <Dialog open title={WELCOME_TITLE} onClose={dismissTutorial}>
        <p className="text-sm text-muted">
          램프가 챙길 물건을 기억하려면 네 단계가 필요해요. 밝게 표시되는 곳을 직접 눌러 보면서 한
          단계씩 넘어가요.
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
  return step ? <StepCard step={step} /> : <DoneCard />;
}

function StepCard({ step }: { step: TutorialStep }) {
  const pathname = usePathname();
  const router = useRouter();
  const dismissTutorial = useLampStore((s) => s.dismissTutorial);
  const index = TUTORIAL_STEPS.indexOf(step);
  const target = useTutorialTarget([step.target, navTarget(step.href)], step.focus);
  const spotlightingNav = target.key === navTarget(step.href);
  const showNavButton = target.rect === null && pathname !== step.href;

  return (
    <TutorialSpotlight target={target}>
      <section
        role="dialog"
        aria-label="튜토리얼"
        aria-live="polite"
        className="flex flex-col gap-3 rounded-card border-2 border-accent bg-surface p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 text-xs text-muted">
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-sm font-bold text-surface"
            >
              {index + 1}
            </span>
            튜토리얼 {index + 1} / {TUTORIAL_STEPS.length}
          </span>
          <button
            type="button"
            className="min-h-[44px] px-2 underline-offset-2 hover:underline"
            onClick={dismissTutorial}
          >
            건너뛰기
          </button>
        </div>
        <h2 className="text-lg font-bold">{step.title}</h2>
        <p className="text-sm">{spotlightingNav ? step.navHint : step.instruction}</p>
        {target.rect ? (
          <p className="flex items-center gap-2 text-xs text-muted">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 animate-pulse rounded-full bg-accent"
            />
            밝게 표시된 곳에서 해 주세요.
          </p>
        ) : null}
        {step.id === 'apply' || showNavButton ? (
          <div className="flex flex-wrap justify-end gap-2">
            {step.id === 'apply' ? (
              <Button variant="ghost" onClick={dismissTutorial}>
                여기서 마치기
              </Button>
            ) : null}
            {showNavButton ? (
              <Button variant="primary" onClick={() => router.push(step.href)}>
                {step.action}
              </Button>
            ) : null}
          </div>
        ) : null}
      </section>
    </TutorialSpotlight>
  );
}

function DoneCard() {
  const dismissTutorial = useLampStore((s) => s.dismissTutorial);
  return (
    <TutorialSpotlight target={null}>
      <section
        role="dialog"
        aria-label="튜토리얼"
        aria-live="polite"
        className="flex flex-col gap-3 rounded-card border-2 border-accent bg-surface p-5 shadow-2xl"
      >
        <p className="text-xs text-muted">
          튜토리얼 {TUTORIAL_STEPS.length} / {TUTORIAL_STEPS.length}
        </p>
        <h2 className="text-lg font-bold">{DONE_TITLE}</h2>
        <p className="text-sm text-muted">
          이제 램프가 챙길 물건을 기억해요. 설정은 언제든 대화나 직접 설정에서 바꿀 수 있어요.
        </p>
        <div className="flex justify-end">
          <Button variant="primary" onClick={dismissTutorial}>
            닫기
          </Button>
        </div>
      </section>
    </TutorialSpotlight>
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
