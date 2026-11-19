import type { Intensity, LedPattern, MotionType, Situation } from '@lamp/schema';
import type { LampState } from '@lamp/behavior-engine';

export const MOTION_LABELS: Record<MotionType, string> = {
  pointing: '가리키기',
  nodding: '끄덕이기',
  shaking: '흔들기',
  none: '없음',
};

export const INTENSITY_LABELS: Record<Intensity, string> = {
  low: '부드럽게',
  medium: '기본',
  high: '또렷하게',
};

export const PATTERN_LABELS: Record<LedPattern, string> = {
  steady: '고정',
  pulse: '숨쉬기',
  blink: '깜빡임',
};

export const SITUATION_LABELS: Record<Situation, string> = {
  missingItem: '안 챙긴 물건이 있을 때',
  allReady: '물건을 모두 챙겼을 때',
  doorWarning: '물건을 놓고 문을 열었을 때',
};

export const STATE_LABELS: Record<LampState, string> = {
  IDLE: '대기',
  CHECKING: '확인 중',
  MISSING: '안내 중',
  ALL_READY: '완료',
  DOOR_WARNING: '경고',
};
