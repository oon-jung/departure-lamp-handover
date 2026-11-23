import type { LampConfig } from '@lamp/schema';
import type { TutorialState } from '@/store/useLampStore';

export type TutorialStepId = 'say' | 'accept' | 'preview' | 'apply';

export interface TutorialStep {
  id: TutorialStepId;
  /** 짧은 단계 이름(환영 팝업 목록·코치 카드 제목). */
  title: string;
  /** 사용자가 지금 해야 할 행동. 이 행동을 실제로 해야만 다음 단계로 넘어간다. */
  instruction: string;
  /** 행동을 할 수 있는 화면. 다른 화면에 있으면 메뉴 링크를 밝게 비추거나 이동 버튼을 보여 준다. */
  href: string;
  /** 이동 버튼 글자(메뉴 링크를 찾지 못했을 때만). */
  action: string;
  /** 밝게 비출 요소의 `data-tutorial` 값. 화면에 없으면 `nav:<href>` 메뉴 링크로 대신한다. */
  target: string;
  /** 다른 화면에서 메뉴 링크를 비출 때의 안내. */
  navHint: string;
  /**
   * `target` 안에서 실제로 눌러야 할 요소의 `data-tutorial` 값.
   * 대상이 화면보다 커서 카드가 들어갈 자리가 없으면 이 요소만 비춘다(휴대폰의 추천 카드).
   */
  focus?: string;
}

/** 사이드바·하단 메뉴 링크의 `data-tutorial` 값. */
export const navTarget = (href: string) => `nav:${href}`;

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'say',
    title: '자주 잊는 물건 말하기',
    instruction:
      '자주 두고 가는 물건을 적어 보내 주세요. 예: "에어팟이랑 지갑을 자주 두고 가요". 추천이 오기까지 10초쯤 걸려요.',
    href: '/chat',
    action: '대화창 열기',
    target: 'chat-composer',
    navHint: '메뉴에서 "대화창"을 눌러 주세요.',
  },
  {
    id: 'accept',
    title: '추천 설정 적용하기',
    instruction:
      '추천 카드에서 물건과 순서를 확인하고 "이 설정 적용"을 눌러 주세요. 마음에 안 들면 대화창에서 다시 말해도 돼요.',
    href: '/chat',
    action: '추천 보기',
    target: 'proposal-card',
    focus: 'proposal-apply',
    navHint: '추천 카드는 대화창에 있어요. 메뉴에서 "대화창"을 눌러 주세요.',
  },
  {
    id: 'preview',
    title: '미리보기에서 동작 보기',
    instruction: '"재생"을 누르거나 상황 버튼을 눌러 램프가 어떻게 움직이는지 확인해 주세요.',
    href: '/simulate',
    action: '미리보기 열기',
    target: 'sim-stage',
    focus: 'sim-controls',
    navHint: '메뉴에서 "미리보기"를 눌러 주세요.',
  },
  {
    id: 'apply',
    title: '램프에 보내기',
    instruction:
      '소유자로 로그인한 뒤 PC에서 램프를 USB로 연결하고 설정을 보내 주세요. 램프가 없다면 여기서 마쳐도 돼요.',
    href: '/apply',
    action: '보내기 화면 열기',
    target: 'apply-steps',
    navHint: '"보내기 화면 열기"를 눌러 주세요.',
  },
];

export interface TutorialInput {
  config: LampConfig | null;
  proposal: LampConfig | null;
  tutorial: TutorialState;
}

/** 각 단계의 완료 여부. 상태에서 파생되므로 실제 행동 없이는 바뀌지 않는다. */
export function tutorialDone(s: TutorialInput): Record<TutorialStepId, boolean> {
  return {
    say: s.proposal !== null || s.config !== null,
    accept: s.config !== null,
    preview: s.tutorial.simulateVisited,
    apply: s.tutorial.applied,
  };
}

/** 첫 미완료 단계. 모두 끝났으면 null(완료 카드). */
export function currentTutorialStep(s: TutorialInput): TutorialStep | null {
  const done = tutorialDone(s);
  return TUTORIAL_STEPS.find((step) => !done[step.id]) ?? null;
}

/** 건너뛰기(또는 완료 후 닫기) 전까지는 항상 보인다. */
export function tutorialVisible(s: TutorialInput): boolean {
  return !s.tutorial.dismissed;
}
