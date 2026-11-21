import type { Intensity, LedPattern, MotionType, ScenarioId, Situation } from '@lamp/schema';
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

export const MOTION_ACTION_LABELS: Record<MotionType, string> = {
  pointing: '해당 물건 가리키기',
  nodding: '고개 끄덕이기',
  shaking: '고개 흔들기',
  none: '없음',
};

/** zod 경로(인덱스는 *) -> 한국어 필드명 */
export const FIELD_LABELS: Record<string, string> = {
  name: '설정 이름',
  items: '준비할 물건',
  'items.*.label': '물건 이름',
  'items.*.oledLabel': 'OLED 이름',
  'items.*.switchIndex': '받침판 번호',
  'items.*.enabled': '알림 받기',
  'behaviors.*.motion': '램프 동작',
  'behaviors.*.intensity': '움직임 스타일',
  'behaviors.*.repeat': '반복 횟수',
  'behaviors.*.durationMs': '동작 길이',
  'behaviors.*.led.brightness': '밝기',
  'behaviors.*.led.pattern': '패턴',
  'behaviors.*.showReasonOnOled': '화면에 이유 표시',
  'timing.checkDelayMs': '확인 지연',
  'timing.repeatIntervalMs': '재알림 간격',
  'timing.presenceTimeoutMs': '자리 비움 판단 시간',
  'timing.pirCooldownMs': '감지 대기 시간',
  'idle.ledBrightness': '대기 밝기',
  'calibration.pan.rest': '기본 자세(좌우)',
  'calibration.pan.user': '사용자 방향',
  'calibration.pan.slots.*': '받침판 방향',
  'calibration.tilt.rest': '기본 자세(상하)',
  'calibration.tilt.down': '물건을 볼 때 숙임',
};

export function describeIssue(issue: {
  path: (string | number)[];
  message: string;
  code: string;
}): string {
  if (issue.code === 'custom' && /duplicate switchIndex/.test(issue.message)) {
    return '받침판 번호가 겹칩니다';
  }
  if (issue.path.length === 1 && issue.path[0] === 'items') {
    if (issue.code === 'too_small') return '물건을 1개 이상 추가해 주세요';
    if (issue.code === 'too_big') return '물건은 3개까지 넣을 수 있어요';
  }
  const situation = issue.path[0] === 'behaviors' ? (issue.path[1] as Situation) : undefined;
  const who = situation && situation in SITUATION_LABELS ? `${SITUATION_LABELS[situation]} ` : '';
  const norm = issue.path.map((p, i) =>
    typeof p === 'number' || (issue.path[0] === 'behaviors' && i === 1) ? '*' : p,
  );
  const key = norm.join('.');
  const itemNo =
    issue.path[0] === 'items' && typeof issue.path[1] === 'number'
      ? `${issue.path[1] + 1}번째 `
      : '';
  const name = `${who}${itemNo}${FIELD_LABELS[key] ?? FIELD_LABELS[String(norm[0])] ?? '설정 값'}`;
  if (key === 'items.*.oledLabel') return `${name}은 영문·숫자·기호 1~10자로 입력해 주세요`;
  if (issue.code === 'not_multiple_of') return `${name}은 20ms 단위로 입력해 주세요`;
  if (issue.code === 'too_small' || issue.code === 'too_big')
    return `${name}이 허용 범위를 벗어났습니다`;
  return `${name} 값이 올바르지 않습니다`;
}

export const STATE_LABELS: Record<LampState, string> = {
  IDLE: '대기',
  CHECKING: '확인 중',
  MISSING: '안내 중',
  ALL_READY: '완료',
  DOOR_WARNING: '경고',
};

export const SCENARIO_LABELS: Record<ScenarioId, string> = {
  ITEM_MISSING_KEYS: '열쇠 두고 가기',
  ALL_PACKED: '모두 챙김',
  DOOR_OPEN_WARNING: '문 열림 경고',
  PICKUP_DURING_ALERT: '알림 중 집음',
  TWO_MISSING_REPEAT: '두 개 누락 재알림',
  PRESENCE_TIMEOUT_MID_MOTION: '알림 중 자리 비움',
  PARTIAL_PICKUP_DURING_ALERT: '1순위만 집음',
};
