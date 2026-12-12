'use client';

import { usePathname, useRouter } from 'next/navigation';
import { CheckIcon, LampLogoIcon } from '@/components/Icons';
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
 *    "다음" 버튼은 없고, 그 행동을 실제로 해야(추천 도착·적용·재생·전송) 다음 단계로 넘어간다.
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
        <p className="text-sm leading-relaxed text-muted">
          램프가 챙길 물건을 기억하려면 네 단계가 필요해요. 밝게 표시되는 곳을 직접 눌러 보면서 한
          단계씩 넘어가요.
        </p>
        <ol className="my-4 flex flex-col gap-2 text-sm">
          {TUTORIAL_STEPS.map((step, i) => (
            <li
              key={step.id}
              className="flex items-center gap-3 rounded-lg border border-line/70 bg-bg/60 px-3 py-2"
            >
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-soft text-xs font-bold text-accent"
              >
                {i + 1}
              </span>
              <span className="font-medium text-ink">{step.title}</span>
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
        className="animate-fade-up flex flex-col gap-3 rounded-card border border-accent/40 bg-surface p-5 shadow-[0_20px_50px_rgba(24,32,29,0.28)]"
      >
        <div className="flex items-center justify-between gap-2 text-xs text-muted">
          <span className="flex items-center gap-2 font-semibold text-accent">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-bold text-surface"
            >
              {index + 1}
            </span>
            튜토리얼 {index + 1} / {TUTORIAL_STEPS.length}
          </span>
          <button
            type="button"
            className="min-h-[36px] cursor-pointer rounded-lg px-2.5 text-xs font-medium text-muted transition hover:bg-soft hover:text-ink"
            onClick={dismissTutorial}
          >
            건너뛰기
          </button>
        </div>

        <div aria-hidden="true" className="grid grid-cols-4 gap-1.5">
          {TUTORIAL_STEPS.map((s, i) => (
            <span
              key={s.id}
              className={`h-1.5 rounded-full transition-colors ${
                i < index ? 'bg-accent/55' : i === index ? 'bg-accent' : 'bg-line'
              }`}
            />
          ))}
        </div>

        <div className="flex flex-col gap-1.5">
          <h2 className="text-base font-bold tracking-tight text-ink">{step.title}</h2>
          <p className="text-sm leading-relaxed text-ink/90">
            {spotlightingNav ? step.navHint : step.instruction}
          </p>
        </div>

        {target.rect ? (
          <div className="flex items-center gap-2 rounded-lg bg-soft/80 px-3 py-2 text-xs font-medium text-accent">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent"
            />
            밝게 표시된 곳에서 해 주세요.
          </div>
        ) : null}

        {step.id === 'apply' || showNavButton ? (
          <div className="flex flex-wrap justify-end gap-2 pt-1">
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
        className="animate-fade-up flex flex-col gap-3 rounded-card border border-accent/40 bg-surface p-5 shadow-[0_20px_50px_rgba(24,32,29,0.28)]"
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
            <CheckIcon size={14} />
            튜토리얼 {TUTORIAL_STEPS.length} / {TUTORIAL_STEPS.length}
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-soft text-accent">
            <LampLogoIcon size={16} />
          </span>
        </div>
        <h2 className="text-lg font-bold tracking-tight">{DONE_TITLE}</h2>
        <p className="text-sm leading-relaxed text-muted">
          이제 램프가 챙길 물건을 기억해요. 설정은 언제든 대화나 직접 설정에서 바꿀 수 있어요.
        </p>
        <div className="flex justify-end pt-1">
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
    <div className="flex justify-center pt-1">
      <Button variant="ghost" className="text-xs text-muted hover:text-ink" onClick={restartTutorial}>
        튜토리얼 다시 보기
      </Button>
    </div>
  );
}
