import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { DEFAULT_CONFIG } from '@lamp/schema';

vi.mock('next/dynamic', () => ({ default: () => () => null }));

const push = vi.fn();
const replace = vi.fn();
let search = '';
vi.mock('next/navigation', () => ({
  usePathname: () => '/customize',
  useRouter: () => ({ push, replace }),
  useSearchParams: () => new URLSearchParams(search),
}));

import { INITIAL_TUTORIAL, useLampStore } from '@/store/useLampStore';
import { useDeviceStore } from '@/store/useDeviceStore';
import { selectIsDirty } from '@/store/selectors';
import { useToast } from '@/features/customize/hooks/useToast';
import { SettingsHub } from '@/features/customize/components/SettingsHub';
import { ItemsPanel } from '@/features/customize/components/ItemsPanel';
import { AlertBehaviorTab } from '@/features/customize/components/AlertBehaviorTab';
import { LightTab } from '@/features/customize/components/LightTab';
import { SpeedRepeatTab } from '@/features/customize/components/SpeedRepeatTab';
import { DirectionTab } from '@/features/customize/components/DirectionTab';
import { DetailTabs } from '@/features/customize/components/DetailTabs';
import { SaveBar } from '@/features/customize/components/SaveBar';
import { SettingsSummary } from '@/features/customize/components/SettingsSummary';
import { describeIssue } from '@/lib/labels';

const lamp = () => useLampStore.getState();

beforeEach(() => {
  cleanup();
  push.mockClear();
  replace.mockClear();
  search = '';
  localStorage.clear();
  lamp().setConfig(DEFAULT_CONFIG);
  vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(true);
  useDeviceStore.getState().reset();
  useToast.getState().clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('SettingsHub', () => {
  it('shows enabled item labels and the four rows', () => {
    render(<SettingsHub />);
    expect(screen.getByText('지갑 · 열쇠 · 우산의 이름과 안내 순서')).toBeTruthy();
    expect(screen.getByText('연결 안 됨 · USB로 연결하면 자동 인식')).toBeTruthy();
    expect(screen.getByRole('link', { name: '물건 변경' }).getAttribute('href')).toBe(
      '/customize/items',
    );
    expect(screen.getByRole('link', { name: '세부 설정 열기' }).getAttribute('href')).toBe(
      '/customize/detail',
    );
    expect(screen.getByRole('link', { name: '기기 연결' }).getAttribute('href')).toBe('/apply');
    expect(screen.getByRole('link', { name: 'AI 대화 열기' }).getAttribute('href')).toBe('/chat');
    expect(screen.getByRole('link', { name: '전체 설정 확인' }).getAttribute('href')).toBe(
      '/customize/summary',
    );
  });

  it('leaves out disabled items and reflects connection', () => {
    lamp().setConfig({
      ...DEFAULT_CONFIG,
      items: DEFAULT_CONFIG.items.map((i) => (i.id === 'keys' ? { ...i, enabled: false } : i)),
    });
    useDeviceStore.getState().setStatus('connected');
    render(<SettingsHub />);
    expect(screen.getByText('지갑 · 우산의 이름과 안내 순서')).toBeTruthy();
    expect(screen.getByText('램프 연결됨')).toBeTruthy();
  });
});

describe('ItemsPanel', () => {
  it('toggle changes draft.items[i].enabled but not config', () => {
    render(<ItemsPanel />);
    fireEvent.click(screen.getByRole('switch', { name: '지갑 알림 받기' }));
    expect(lamp().draft.items[0].enabled).toBe(false);
    expect(lamp().config!.items[0].enabled).toBe(true);
  });

  it('reorders with the arrow buttons and disables the ends', () => {
    render(<ItemsPanel />);
    expect((screen.getByRole('button', { name: '지갑 위로' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(
      (screen.getByRole('button', { name: '우산 아래로' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '지갑 아래로' }));
    expect(lamp().draft.items.map((i) => i.id)).toEqual(['keys', 'wallet', 'umbrella']);
    expect(lamp().config!.items.map((i) => i.id)).toEqual(['wallet', 'keys', 'umbrella']);
  });

  it('shows sensor hints only while connected', () => {
    render(<ItemsPanel />);
    expect(screen.getAllByText(/감지 상태는 연결 후 확인/).length).toBe(3);
    cleanup();
    act(() => {
      useDeviceStore.getState().setStatus('connected');
      useDeviceStore
        .getState()
        .setSensors({ pir: false, remaining: [true, false, null], door: false });
    });
    render(<ItemsPanel />);
    expect(screen.getByText(/물건 있음/)).toBeTruthy();
    expect(screen.getByText(/비어 있음/)).toBeTruthy();
    expect(screen.getAllByText(/감지 상태는 연결 후 확인/).length).toBe(1);
  });

  it('pads used by other rows are disabled in the edit select', () => {
    render(<ItemsPanel />);
    fireEvent.click(screen.getByRole('button', { name: '지갑 이름 · 받침판 수정' }));
    const opts = Array.from(
      (screen.getByLabelText('지갑 받침판') as HTMLSelectElement).options,
    ).map((o) => [o.value, o.disabled]);
    expect(opts).toEqual([
      ['1', false],
      ['2', true],
      ['3', true],
    ]);
  });

  it('a duplicate switchIndex (backstop) shows an issue and disables save', () => {
    act(() => lamp().updateDraft((c) => ({ ...c, items: c.items.map((it, i) => (i === 0 ? { ...it, switchIndex: 1 } : it)) })));
    render(<ItemsPanel />);
    expect(lamp().draft.items[0].switchIndex).toBe(1);
    expect(screen.getByText('받침판 번호가 겹칩니다')).toBeTruthy();
    const save = screen.getByRole('button', {
      name: '저장하고 설정 메인화면으로',
    }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.click(save);
    expect(lamp().config!.items[0].switchIndex).toBe(0);
  });

  it('limits the label to 12 chars and surfaces non-ASCII OLED names as issues', () => {
    render(<ItemsPanel />);
    fireEvent.click(screen.getByRole('button', { name: '지갑 이름 · 받침판 수정' }));
    expect((screen.getByLabelText('지갑 이름') as HTMLInputElement).maxLength).toBe(12);
    fireEvent.change(screen.getByLabelText('지갑 OLED 이름'), { target: { value: '지갑' } });
    expect(lamp().draft.items[0].oledLabel).toBe('지갑');
    expect(screen.getByText(/OLED 이름/, { selector: 'li' })).toBeTruthy();
  });
});

describe('SettingsHub reset', () => {
  it('resets to first visit after confirmation', () => {
    lamp().addMessage({ role: 'user', content: '안녕' });
    lamp().dismissTutorial();
    expect(lamp().tutorial).not.toEqual(INITIAL_TUTORIAL);
    render(<SettingsHub />);
    fireEvent.click(screen.getByRole('button', { name: '처음 상태로 되돌리기' }));
    expect(screen.getByText('모든 설정을 지울까요?')).toBeTruthy();
    expect(screen.getByText('저장된 설정과 대화가 사라지고 첫 방문 상태로 돌아가요.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '지우기' }));
    expect(lamp().config).toBeNull();
    expect(lamp().messages).toEqual([]);
    expect(lamp().tutorial).toEqual(INITIAL_TUTORIAL);
    expect(screen.getByText('처음 상태로 돌아왔어요')).toBeTruthy();
  });

  it('cancel keeps the config', () => {
    render(<SettingsHub />);
    fireEvent.click(screen.getByRole('button', { name: '처음 상태로 되돌리기' }));
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(lamp().config).not.toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the no-items description when unconfigured', () => {
    lamp().resetConfig();
    render(<SettingsHub />);
    expect(screen.getByText('아직 물건이 없어요 · 추가해 주세요')).toBeTruthy();
  });
});

describe('SettingsSummary unconfigured', () => {
  it('shows 저장된 설정이 없어요 when unconfigured', () => {
    lamp().resetConfig();
    render(<SettingsSummary />);
    expect(screen.getByText('저장된 설정이 없어요')).toBeTruthy();
    expect(screen.getByRole('link', { name: '대화로 정하기' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '직접 설정' })).toBeTruthy();
  });
});

describe('ItemsPanel add and remove', () => {
  it('starts empty, adds a custom item via the form, and enables 저장', () => {
    lamp().resetConfig();
    render(<ItemsPanel />);
    expect(screen.getByText('아직 물건이 없어요. 물건 추가를 눌러 시작해요.')).toBeTruthy();
    const save = () =>
      screen.getByRole('button', { name: '저장하고 설정 메인화면으로' }) as HTMLButtonElement;
    expect(save().disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('물건을 1개 이상 추가해 주세요');
    fireEvent.click(screen.getByRole('button', { name: '물건 추가' }));
    const add = () => screen.getByRole('button', { name: '추가' }) as HTMLButtonElement;
    expect(add().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('새 물건 이름'), { target: { value: '텀블러' } });
    fireEvent.change(screen.getByLabelText('새 물건 OLED 영문'), { target: { value: '텀블러' } });
    expect(add().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('새 물건 OLED 영문'), { target: { value: 'Tumbler' } });
    fireEvent.click(add());
    expect(screen.getByText('텀블러')).toBeTruthy();
    expect(screen.getAllByText(/받침판 1/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/아직 물건이 없어요/)).toBeNull();
    expect(lamp().draft.items).toEqual([
      { id: 'custom', label: '텀블러', oledLabel: 'Tumbler', enabled: true, switchIndex: 0 },
    ]);
    expect(save().disabled).toBe(false);
  });

  it('renders two custom items separately and 삭제 removes the right one', () => {
    lamp().updateDraft((c) => ({
      ...c,
      items: [
        { id: 'custom', label: '텀블러', oledLabel: 'Tumbler', enabled: true, switchIndex: 0 },
        { id: 'custom', label: '도시락', oledLabel: 'Lunch', enabled: true, switchIndex: 1 },
      ],
    }));
    render(<ItemsPanel />);
    expect(screen.getByText('텀블러')).toBeTruthy();
    expect(screen.getByText('도시락')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '도시락 삭제' }));
    expect(screen.getByText('텀블러')).toBeTruthy();
    expect(screen.queryByText(/도시락/)).toBeNull();
    expect(lamp().draft.items.map((i) => i.label)).toEqual(['텀블러']);
  });

  it('deleting the first of two custom rows keeps only the second', () => {
    lamp().updateDraft((c) => ({
      ...c,
      items: [
        { id: 'custom', label: '텀블러', oledLabel: 'Tumbler', enabled: true, switchIndex: 0 },
        { id: 'custom', label: '도시락', oledLabel: 'Lunch', enabled: true, switchIndex: 1 },
      ],
    }));
    render(<ItemsPanel />);
    fireEvent.click(screen.getByRole('button', { name: '텀블러 삭제' }));
    expect(screen.getByText('도시락')).toBeTruthy();
    expect(screen.queryByText(/텀블러/)).toBeNull();
    expect(lamp().draft.items.map((i) => i.label)).toEqual(['도시락']);
  });

  it('never submits a pad that became taken while the form was open', () => {
    const base = (label: string, switchIndex: 0 | 1 | 2) => ({
      id: 'custom' as const,
      label,
      oledLabel: 'Item',
      enabled: true,
      switchIndex,
    });
    lamp().updateDraft((c) => ({ ...c, items: [base('가', 0), base('나', 1)] }));
    render(<ItemsPanel />);
    fireEvent.click(screen.getByRole('button', { name: '물건 추가' }));
    expect((screen.getByLabelText('새 물건 받침판') as HTMLSelectElement).value).toBe('3');
    act(() => {
      lamp().updateDraft((c) => ({ ...c, items: [...c.items, base('다', 2)].slice(0, 3) }));
      lamp().updateDraft((c) => ({ ...c, items: c.items.filter((i) => i.label !== '가') }));
    });
    fireEvent.change(screen.getByLabelText('새 물건 이름'), { target: { value: '텀블러' } });
    fireEvent.change(screen.getByLabelText('새 물건 OLED 영문'), { target: { value: 'Tumbler' } });
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    const idx = lamp().draft.items.map((i) => i.switchIndex);
    expect(idx).toHaveLength(3);
    expect(new Set(idx).size).toBe(3);
    expect(lamp().draft.items.find((i) => i.label === '텀블러')?.switchIndex).toBe(0);
  });

  it('disables 물건 추가 at three items', () => {
    render(<ItemsPanel />);
    expect((screen.getByRole('button', { name: '물건 추가' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.getByText('받침판은 3개까지')).toBeTruthy();
  });
});

describe('describeIssue for items count', () => {
  it('explains too few and too many items', () => {
    expect(describeIssue({ path: ['items'], code: 'too_small', message: '' })).toBe(
      '물건을 1개 이상 추가해 주세요',
    );
    expect(describeIssue({ path: ['items'], code: 'too_big', message: '' })).toBe(
      '물건은 3개까지 넣을 수 있어요',
    );
  });
});

describe('AlertBehaviorTab', () => {
  it('toggle OFF sets motion none and ON restores the default', () => {
    render(<AlertBehaviorTab />);
    fireEvent.click(screen.getByRole('switch', { name: '안 챙긴 물건이 있을 때 알림' }));
    expect(lamp().draft.behaviors.missingItem.motion).toBe('none');
    expect(lamp().config!.behaviors.missingItem.motion).toBe('pointing');
    expect(screen.getByText('없음')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: '안 챙긴 물건이 있을 때 알림' }));
    expect(lamp().draft.behaviors.missingItem.motion).toBe('pointing');
  });

  it('shows default action labels', () => {
    render(<AlertBehaviorTab />);
    expect(screen.getByText('해당 물건 가리키기')).toBeTruthy();
    expect(screen.getByText('고개 끄덕이기')).toBeTruthy();
    expect(screen.getByText('고개 흔들기')).toBeTruthy();
  });

  it('style segment sets all three intensities; mixed shows none selected', () => {
    render(<AlertBehaviorTab />);
    const pressed = () =>
      screen.getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(pressed().length).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: '또렷하게' }));
    const b = lamp().draft.behaviors;
    expect([b.missingItem.intensity, b.allReady.intensity, b.doorWarning.intensity]).toEqual([
      'high',
      'high',
      'high',
    ]);
    expect(pressed().map((x) => x.textContent)).toEqual(['또렷하게']);
  });
});

describe('LightTab', () => {
  it('writes brightness, pattern and reason toggle to the draft', () => {
    render(<LightTab />);
    fireEvent.click(screen.getByRole('button', { name: /기다리는 중/ }));
    fireEvent.change(screen.getByLabelText('대기 밝기'), { target: { value: '55' } });
    expect(lamp().draft.idle.ledBrightness).toBe(55);
    fireEvent.click(screen.getByRole('button', { name: /안 챙긴 물건이 있을 때/ }));
    fireEvent.change(screen.getByLabelText('안 챙긴 물건이 있을 때 밝기'), {
      target: { value: '40' },
    });
    expect(lamp().draft.behaviors.missingItem.led.brightness).toBe(40);
    fireEvent.click(screen.getByRole('button', { name: /물건을 모두 챙겼을 때/ }));
    const card = screen.getByRole('group', { name: '물건을 모두 챙겼을 때' });
    fireEvent.click(within(card).getByRole('button', { name: '깜빡임' }));
    expect(lamp().draft.behaviors.allReady.led.pattern).toBe('blink');
    fireEvent.click(
      within(card).getByRole('switch', { name: '물건을 모두 챙겼을 때 화면에 이유 표시' }),
    );
    expect(lamp().draft.behaviors.allReady.showReasonOnOled).toBe(false);
    expect(lamp().config!.idle.ledBrightness).toBe(30);
  });
});

describe('SpeedRepeatTab', () => {
  it('shows seconds and stores ms; repeat steps within 1..5', () => {
    render(<SpeedRepeatTab />);
    expect(screen.getAllByText('5.0초').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('안 챙긴 물건이 있을 때 동작 길이'), {
      target: { value: '3000' },
    });
    expect(lamp().draft.behaviors.missingItem.durationMs).toBe(3000);
    expect(screen.getByText('3.0초')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('재알림 간격'), { target: { value: '30000' } });
    expect(lamp().draft.timing.repeatIntervalMs).toBe(30000);

    const dec = () =>
      screen.getByRole('button', {
        name: '안 챙긴 물건이 있을 때 반복 횟수 줄이기',
      }) as HTMLButtonElement;
    fireEvent.click(dec());
    fireEvent.click(dec());
    expect(lamp().draft.behaviors.missingItem.repeat).toBe(1);
    expect(dec().disabled).toBe(true);
  });

  it('advanced section edits timing numbers', () => {
    render(<SpeedRepeatTab />);
    expect(screen.getByText('고급').closest('details')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('확인 지연 (ms)'), { target: { value: '400' } });
    expect(lamp().draft.timing.checkDelayMs).toBe(400);
    fireEvent.change(screen.getByLabelText('자리 비움 판단 시간 (ms)'), {
      target: { value: '30000' },
    });
    expect(lamp().draft.timing.presenceTimeoutMs).toBe(30000);
    fireEvent.change(screen.getByLabelText('감지 대기 시간 (ms)'), { target: { value: '5000' } });
    expect(lamp().draft.timing.pirCooldownMs).toBe(5000);
  });
});

describe('SpeedRepeatTab advanced bounds', () => {
  it('carries schema min/max on the inputs and clamps out-of-range values on blur', () => {
    render(<SpeedRepeatTab />);
    const bounds: [string, string, string, number][] = [
      ['확인 지연 (ms)', '0', '3000', 0],
      ['자리 비움 판단 시간 (ms)', '1000', '300000', 0],
      ['감지 대기 시간 (ms)', '0', '60000', 0],
    ];
    for (const [label, min, max] of bounds) {
      const input = screen.getByLabelText(label) as HTMLInputElement;
      expect(input.min).toBe(min);
      expect(input.max).toBe(max);
      expect(input.step).toBe('20');
    }
    const check = screen.getByLabelText('확인 지연 (ms)');
    fireEvent.change(check, { target: { value: '9000' } });
    fireEvent.blur(check);
    expect(lamp().draft.timing.checkDelayMs).toBe(3000);
    const presence = screen.getByLabelText('자리 비움 판단 시간 (ms)');
    fireEvent.change(presence, { target: { value: '200' } });
    fireEvent.blur(presence);
    expect(lamp().draft.timing.presenceTimeoutMs).toBe(1000);
    const cooldown = screen.getByLabelText('감지 대기 시간 (ms)');
    fireEvent.change(cooldown, { target: { value: '-20' } });
    fireEvent.blur(cooldown);
    expect(lamp().draft.timing.pirCooldownMs).toBe(0);
  });
});

describe('DirectionTab', () => {
  it('writes angles to the draft', () => {
    render(<DirectionTab />);
    fireEvent.change(screen.getByLabelText('대상 물건'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('받침판 2 방향'), { target: { value: '100' } });
    expect(lamp().draft.calibration.pan.slots).toEqual([50, 100, 130]);
    fireEvent.change(screen.getByLabelText('사용자 방향'), { target: { value: '70' } });
    expect(lamp().draft.calibration.pan.user).toBe(70);
    fireEvent.change(screen.getByLabelText('기본 자세 (좌우)'), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText('기본 자세 (상하)'), { target: { value: '85' } });
    fireEvent.change(screen.getByLabelText('물건을 볼 때 숙임'), { target: { value: '120' } });
    expect(lamp().draft.calibration.pan.rest).toBe(80);
    expect(lamp().draft.calibration.tilt).toEqual({ rest: 85, down: 120 });
    expect(screen.getByText('실물 램프를 연결하면 움직임을 바로 확인할 수 있어요.')).toBeTruthy();
  });

  it('debounces setServo preview by 300ms only when connected', () => {
    vi.useFakeTimers();
    const send = vi.fn().mockResolvedValue({});
    useDeviceStore.getState().setStatus('connected');
    useDeviceStore.getState().setTransport({ send } as never);
    render(<DirectionTab />);
    fireEvent.change(screen.getByLabelText('받침판 1 방향'), { target: { value: '60' } });
    fireEvent.change(screen.getByLabelText('받침판 1 방향'), { target: { value: '65' } });
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(send).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ cmd: 'setServo', pan: 65, tilt: 110 });
    fireEvent.change(screen.getByLabelText('물건을 볼 때 숙임'), { target: { value: '120' } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(send).toHaveBeenLastCalledWith({ cmd: 'setServo', pan: 65, tilt: 120 });
  });

  it('does not send when disconnected', () => {
    vi.useFakeTimers();
    const send = vi.fn();
    useDeviceStore.getState().setTransport({ send } as never);
    render(<DirectionTab />);
    fireEvent.change(screen.getByLabelText('받침판 1 방향'), { target: { value: '60' } });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('DetailTabs', () => {
  it('defaults to the alert tab and switches with router.replace', () => {
    render(<DetailTabs />);
    expect(screen.getByRole('tablist')).toBeTruthy();
    expect(screen.getByRole('tab', { name: '알림 동작' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByText('알림을 받을 상황')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: '조명' }));
    expect(replace).toHaveBeenCalledWith('/customize/detail?tab=light', { scroll: false });
  });

  it('renders the tab from the query string', () => {
    search = 'tab=direction';
    render(<DetailTabs />);
    expect(screen.getByRole('tab', { name: '물건 방향' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByLabelText('사용자 방향')).toBeTruthy();
    cleanup();
    search = 'tab=bogus';
    render(<DetailTabs />);
    expect(screen.getByRole('tab', { name: '알림 동작' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });
});

describe('SaveBar', () => {
  it('cancel reverts the draft and navigates to /customize', () => {
    lamp().updateDraft((c) => ({ ...c, name: '수정' }));
    render(<SaveBar />);
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(lamp().draft.name).toBe(DEFAULT_CONFIG.name);
    expect(selectIsDirty(lamp())).toBe(false);
    expect(push).toHaveBeenCalledWith('/customize');
  });

  it('save writes the draft to config, navigates, and raises the toast', () => {
    lamp().updateDraft((c) => ({ ...c, name: '수정' }));
    render(<SaveBar />);
    fireEvent.click(screen.getByRole('button', { name: '저장하고 설정 메인화면으로' }));
    expect(lamp().config!.name).toBe('수정');
    expect(push).toHaveBeenCalledWith('/customize');
    cleanup();
    render(<SettingsHub />);
    expect(screen.getByRole('status').textContent).toBe('저장했어요');
  });

  it('just navigates when clean', () => {
    render(<SaveBar />);
    fireEvent.click(screen.getByRole('button', { name: '저장하고 설정 메인화면으로' }));
    expect(push).toHaveBeenCalledWith('/customize');
    cleanup();
    render(<SettingsHub />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('SettingsSummary', () => {
  it('reads the saved config only and links to edit screens', () => {
    lamp().updateDraft((c) => ({ ...c, items: c.items.map((i) => ({ ...i, label: '초안' })) }));
    render(<SettingsSummary />);
    expect(screen.queryByText(/초안/)).toBeNull();
    expect(screen.getAllByText(/지갑/).length).toBeGreaterThan(0);
    const hrefs = screen.getAllByRole('link', { name: /수정/ }).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(
      expect.arrayContaining([
        '/customize/items',
        '/customize/detail?tab=alert',
        '/customize/detail?tab=light',
        '/customize/detail?tab=speed',
      ]),
    );
    expect(screen.getByRole('link', { name: '미리보기로' }).getAttribute('href')).toBe('/simulate');
    expect(screen.getByRole('link', { name: '램프에 적용' }).getAttribute('href')).toBe('/apply');
  });
});
