import type { LampConfig } from '@lamp/schema';
import type { ChatMessage, TutorialState } from '@/store/useLampStore';

export type TutorialStepId = 'say' | 'accept' | 'preview' | 'apply';

export interface TutorialStep {
  id: TutorialStepId;
  title: string;
  href: string;
  action: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  { id: 'say', title: '자주 잊는 물건 말하기', href: '/chat', action: '대화 시작' },
  { id: 'accept', title: '추천 설정 확인하고 적용', href: '/chat', action: '추천 보기' },
  { id: 'preview', title: '미리보기에서 램프 동작 보기', href: '/simulate', action: '미리보기 열기' },
  { id: 'apply', title: '램프에 보내기 (소유자)', href: '/apply', action: '램프에 보내기' },
];

interface TutorialInput {
  messages: ChatMessage[];
  config: LampConfig | null;
  tutorial: TutorialState;
}

export function tutorialDone(s: TutorialInput): Record<TutorialStepId, boolean> {
  return {
    say: s.messages.some((m) => m.role === 'user'),
    accept: s.config !== null,
    preview: s.tutorial.simulateVisited,
    apply: s.tutorial.applied,
  };
}

export function tutorialVisible(s: TutorialInput): boolean {
  if (s.tutorial.dismissed) return false;
  return Object.values(tutorialDone(s)).some((done) => !done);
}
