import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/apply',
  useRouter: () => ({ push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { DEFAULT_CONFIG } from '@lamp/schema';
import { DeviceError, MockTransport } from '@/lib/transport';
import { useDeviceStore } from '@/store/useDeviceStore';
import { useLampStore } from '@/store/useLampStore';
import { ApplySteps } from '@/features/apply/components/ApplySteps';
import { SensorCheckStep } from '@/features/apply/components/SensorCheckStep';

const dev = () => useDeviceStore.getState();

beforeEach(() => {
  cleanup();
  push.mockClear();
  localStorage.clear();
  useLampStore.getState().setConfig(DEFAULT_CONFIG);
  vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(true);
  useLampStore.getState().restartTutorial();
  dev().reset();
  process.env.NEXT_PUBLIC_DEFAULT_TRANSPORT = 'mock';
});

afterEach(() => {
  delete process.env.NEXT_PUBLIC_DEFAULT_TRANSPORT;
  vi.useRealTimers();
});

describe('ApplySteps', () => {
  it('walks connect -> recognize -> send -> done', async () => {
    render(<ApplySteps />);
    expect(screen.getByText('1. 램프 연결')).toBeTruthy();
    expect(screen.getByText('USB 연결 안 됨')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '연결 시작' }));
    await screen.findByText('2. 기기 인식');
    expect(dev().status).toBe('connected');
    expect(screen.getByText('mock')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '설정 전송으로' }));
    expect(screen.getByText('3. 설정 전송')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '램프에 전송' }));
    await screen.findByText('4. 전송 완료');
    expect(screen.getByText('설정을 램프에 저장했어요')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '저장 확인' }));
    await screen.findByText('램프 설정이 저장본과 같아요');
  });

  it('marks applied after a successful send', async () => {
    render(<ApplySteps />);
    expect(useLampStore.getState().tutorial.applied).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: '연결 시작' }));
    await screen.findByText('2. 기기 인식');
    fireEvent.click(screen.getByRole('button', { name: '설정 전송으로' }));
    fireEvent.click(screen.getByRole('button', { name: '램프에 전송' }));
    await screen.findByText('4. 전송 완료');
    expect(useLampStore.getState().tutorial.applied).toBe(true);
  });

  it('blocks the steps when unconfigured', () => {
    useLampStore.getState().resetConfig();
    render(<ApplySteps />);
    expect(screen.getByText('먼저 설정을 만들어 주세요')).toBeTruthy();
    expect(screen.getByText('설정을 저장한 뒤 램프에 보낼 수 있어요.')).toBeTruthy();
    expect(screen.queryByText('1. 램프 연결')).toBeNull();
  });

  it('shows the NVS warning when persisted is false', async () => {
    render(<ApplySteps />);
    // swap the transport factory result by pre-failing NVS through the env-created mock
    const orig = MockTransport.prototype.send;
    vi.spyOn(MockTransport.prototype, 'send').mockImplementation(async function (this: MockTransport, c) {
      const r = await orig.call(this, c);
      return c.cmd === 'setConfig' ? { ...r, persisted: false, warning: 'nvs_save_failed' } : r;
    });
    fireEvent.click(screen.getByRole('button', { name: '연결 시작' }));
    await screen.findByText('2. 기기 인식');
    fireEvent.click(screen.getByRole('button', { name: '설정 전송으로' }));
    fireEvent.click(screen.getByRole('button', { name: '램프에 전송' }));
    await screen.findByText('저장은 안 됐지만 지금은 동작합니다. 재부팅하면 이전 설정으로 돌아갑니다');
    vi.restoreAllMocks();
  });

  it('returns to step 1 with an error when the device disconnects', async () => {
    render(<ApplySteps />);
    fireEvent.click(screen.getByRole('button', { name: '연결 시작' }));
    await screen.findByText('2. 기기 인식');
    act(() => {
      (dev().transport as unknown as { emit(e: unknown): void }).emit({
        evt: 'log',
        level: 'warn',
        msg: 'disconnected',
      });
    });
    await screen.findByText('1. 램프 연결');
    expect(screen.getByText('연결이 끊겼어요. 케이블을 확인하고 다시 연결해 주세요')).toBeTruthy();
  });

  it('disables connect when the browser is unsupported', () => {
    process.env.NEXT_PUBLIC_DEFAULT_TRANSPORT = 'serial';
    render(<ApplySteps />);
    expect(screen.getByRole('button', { name: '연결 시작' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Chrome/Edge 데스크톱에서 USB로 연결해 주세요')).toBeTruthy();
  });

  it('shows the mobile notice', () => {
    render(<ApplySteps />);
    expect(
      screen.getByText('실물 램프 적용은 PC에서 해 주세요. 설정은 이 기기에 저장되어 있어요.'),
    ).toBeTruthy();
  });
});

describe('ApplySteps stale completions and read-only summary', () => {
  it('stays on step 1 when unplugged during a pending setConfig, and blocks navigation while sending', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const orig = MockTransport.prototype.send;
    vi.spyOn(MockTransport.prototype, 'send').mockImplementation(async function (this: MockTransport, c) {
      if (c.cmd === 'setConfig') {
        await gate;
        return { ok: false, cmd: 'setConfig', error: 'disconnected' };
      }
      return orig.call(this, c);
    });
    render(<ApplySteps />);
    fireEvent.click(screen.getByRole('button', { name: '연결 시작' }));
    await screen.findByText('2. 기기 인식');
    fireEvent.click(screen.getByRole('button', { name: '설정 전송으로' }));
    fireEvent.click(screen.getByRole('button', { name: '램프에 전송' }));
    await screen.findByRole('button', { name: '전송 중' });
    expect(screen.getByRole('button', { name: '기기 관리로' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: '취소' }).hasAttribute('disabled')).toBe(true);
    act(() => {
      (dev().transport as unknown as { emit(e: unknown): void }).emit({ evt: 'log', level: 'warn', msg: 'disconnected' });
    });
    await screen.findByText('1. 램프 연결');
    await act(async () => {
      release();
      await gate;
    });
    expect(screen.getByText('1. 램프 연결')).toBeTruthy();
    expect(screen.queryByText('4. 전송 완료')).toBeNull();
    vi.restoreAllMocks();
  });

  it('shows the saved values in the confirmation without edit links or apply buttons', async () => {
    render(<ApplySteps />);
    fireEvent.click(screen.getByRole('button', { name: '연결 시작' }));
    await screen.findByText('2. 기기 인식');
    fireEvent.click(screen.getByRole('button', { name: '설정 전송으로' }));
    fireEvent.click(screen.getByRole('button', { name: '전체 설정 보기' }));
    expect(screen.getByText('준비할 물건')).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryAllByRole('link', { name: /수정/ })).toHaveLength(0);
    expect(screen.queryByRole('link', { name: '미리보기로' })).toBeNull();
    expect(screen.queryByRole('link', { name: '램프에 적용' })).toBeNull();
  });
});

describe('ApplySteps reconnect and initial step', () => {
  it('failure shows 다시 연결 and the next connect creates a new transport', async () => {
    const orig = MockTransport.prototype.send;
    vi.spyOn(MockTransport.prototype, 'send').mockImplementation(async function (this: MockTransport, c) {
      if (c.cmd === 'setConfig') throw new DeviceError('timeout');
      return orig.call(this, c);
    });
    render(<ApplySteps />);
    fireEvent.click(screen.getByRole('button', { name: '연결 시작' }));
    await screen.findByText('2. 기기 인식');
    const first = dev().transport;
    fireEvent.click(screen.getByRole('button', { name: '설정 전송으로' }));
    fireEvent.click(screen.getByRole('button', { name: '램프에 전송' }));
    await screen.findByText('4. 전송 완료');
    fireEvent.click(screen.getByRole('button', { name: '다시 연결' }));
    await screen.findByText('1. 램프 연결');
    fireEvent.click(screen.getByRole('button', { name: '연결 시작' }));
    await screen.findByText('2. 기기 인식');
    expect(dev().transport).not.toBe(first);
    vi.restoreAllMocks();
  });

  it('starts at step 2 when the device is already connected', async () => {
    const t = new MockTransport();
    dev().setTransport(t);
    const info = await t.connect();
    dev().setInfo(info);
    dev().setStatus('connected');
    render(<ApplySteps />);
    expect(screen.getByText('2. 기기 인식')).toBeTruthy();
    expect(screen.queryByText('연결이 끊겼어요. 케이블을 확인하고 다시 연결해 주세요')).toBeNull();
  });
});

describe('SendStep with an invalid saved config', () => {
  it('disables 램프에 전송 and shows the error status', async () => {
    const bad = { ...DEFAULT_CONFIG, name: '' };
    useLampStore.setState({ config: bad, draft: bad });
    render(<ApplySteps />);
    fireEvent.click(screen.getByRole('button', { name: '연결 시작' }));
    await screen.findByText('2. 기기 인식');
    fireEvent.click(screen.getByRole('button', { name: '설정 전송으로' }));
    expect(screen.getByRole('button', { name: '램프에 전송' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('저장된 설정에 오류가 있어 전송할 수 없어요')).toBeTruthy();
  });
});

describe('SensorCheckStep', () => {
  it('renders null values as "연결 후 확인" and sends a test command', async () => {
    const t = new MockTransport();
    const spy = vi.spyOn(t, 'send');
    dev().setTransport(t);
    await t.connect();
    dev().setStatus('connected');
    render(<SensorCheckStep onBack={() => {}} />);
    expect(screen.getAllByText('연결 후 확인').length).toBeGreaterThanOrEqual(1);
    await waitFor(() => expect(dev().sensors).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: '가리키기' }));
    await waitFor(() => expect(spy.mock.calls.some(([c]) => c.cmd === 'test')).toBe(true));
  });

  it('tells the user when the lamp rejects a test command', async () => {
    const t = new MockTransport();
    const orig = t.send.bind(t);
    vi.spyOn(t, 'send').mockImplementation(async (c) =>
      c.cmd === 'test' ? { ok: false, error: 'unknown cmd' } : orig(c),
    );
    dev().setTransport(t);
    await t.connect();
    dev().setStatus('connected');
    render(<SensorCheckStep onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: '가리키기' }));
    await screen.findByText('램프가 이 명령을 아직 지원하지 않아요');
  });

  it('polls once a second and stops on unmount', async () => {
    const t = new MockTransport();
    const spy = vi.spyOn(t, 'send');
    dev().setTransport(t);
    await t.connect();
    dev().setStatus('connected');
    vi.useFakeTimers();
    const { unmount } = render(<SensorCheckStep onBack={() => {}} />);
    const count = () => spy.mock.calls.filter(([c]) => c.cmd === 'getSensors').length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    const n = count();
    expect(n).toBeGreaterThanOrEqual(3);
    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(count()).toBe(n);
  });
});
