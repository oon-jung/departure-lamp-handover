import type { LampConfig } from '@lamp/schema';
import { INTENSITY_LABELS } from '@/lib/labels';

/** Explain validated changes when a provider returns only a tool call. */
export function summarizeChanges(current: LampConfig | null, next: LampConfig): string {
  const names = next.items.filter(item => item.enabled).map(item => item.label);
  let result = '요청한 설정을 준비했어요.';
  if (!current) {
    result = names.length ? `${names.join(' → ')} 순서로 알려드릴 설정을 준비했어요.` : '물건 알림을 끄는 설정을 준비했어요.';
  } else {
    const renamed = next.items.flatMap(item => {
      const previous = current.items.find(old => old.switchIndex === item.switchIndex);
      return previous && previous.label !== item.label ? [`${previous.label} → ${item.label}`] : [];
    });
    const previousNames = current.items.filter(item => item.enabled).map(item => item.label);
    if (renamed.length) result = `${renamed.join(', ')}로 바꾼 설정을 준비했어요.`;
    else if (names.join('\0') !== previousNames.join('\0')) {
      result = names.length ? `${names.join(' → ')} 순서로 준비했어요.` : '물건 알림을 끄는 설정을 준비했어요.';
    } else if (current.timing.repeatIntervalMs !== next.timing.repeatIntervalMs) {
      result = `${next.timing.repeatIntervalMs / 1000}초마다 다시 알려드릴 설정을 준비했어요.`;
    } else if (current.behaviors.missingItem.intensity !== next.behaviors.missingItem.intensity) {
      result = `움직임을 ‘${INTENSITY_LABELS[next.behaviors.missingItem.intensity]}’로 준비했어요.`;
    } else if (current.behaviors.missingItem.led.brightness !== next.behaviors.missingItem.led.brightness) {
      result = `물건을 안 챙겼을 때 밝기를 ${next.behaviors.missingItem.led.brightness}%로 준비했어요.`;
    } else if (current.idle.ledBrightness !== next.idle.ledBrightness) {
      result = `대기할 때 밝기를 ${next.idle.ledBrightness}%로 준비했어요.`;
    }
  }
  return `${result} 아래 ‘이 설정 적용’을 누르면 저장돼요.`;
}
