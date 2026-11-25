import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('@react-three/fiber', () => ({
  Canvas: () => <div data-testid="canvas" />,
  useFrame: () => {},
  useThree: () => ({}),
}));
vi.mock('@react-three/drei', async () => {
  const { Group: G } = await import('three');
  return {
    OrbitControls: () => null,
    Html: () => null,
    useGLTF: Object.assign(() => ({ scene: new G() }), { preload: () => {} }),
  };
});

import { renderToString } from 'react-dom/server';
import { Group, Object3D, Vector3 } from 'three';
import { tiltToRad } from '@/features/simulate/lib/pose';
import {
  LampScene,
  __resetWebGLProbeForTests,
  type LampSceneProps,
} from '@/features/simulate/components/LampScene';

const base: LampSceneProps = {
  pan: 90,
  tilt: 90,
  led: 0,
  remaining: [true, true, true],
  doorOpen: false,
  itemLabels: ['Wallet', 'Keys', 'Umbrella'],
  itemIds: ['wallet', 'keys', 'umbrella'],
  oledText: null,
};

const SILENT = 'Not implemented';
function suppressJsdomNotImplemented() {
  const orig = console.error;
  return vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes(SILENT)) return;
    orig(...args);
  });
}

afterEach(() => {
  cleanup();
  __resetWebGLProbeForTests();
  vi.restoreAllMocks();
});

describe('LampScene', () => {
  it('renders the fallback when WebGL is unavailable', () => {
    suppressJsdomNotImplemented();
    render(<LampScene {...base} />);
    expect(screen.getByText(/3D 미리보기를 표시할 수 없어요/)).toBeTruthy();
    expect(screen.queryByTestId('canvas')).toBeNull();
  });

  it('renders the canvas when WebGL is available', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => ({})) as unknown as HTMLCanvasElement['getContext'],
    );
    render(<LampScene {...base} />);
    expect(await screen.findByTestId('canvas')).toBeTruthy();
    expect(screen.queryByText(/3D 미리보기를 표시할 수 없어요/)).toBeNull();
  });

  it('shows OLED text only when present', () => {
    suppressJsdomNotImplemented();
    const { rerender } = render(<LampScene {...base} oledText={'Missing:\nKeys'} />);
    expect(screen.getByText(/Missing:/)).toBeTruthy();
    rerender(<LampScene {...base} oledText={null} />);
    expect(screen.queryByText(/Missing:/)).toBeNull();
  });

  it('renders overlay content', () => {
    suppressJsdomNotImplemented();
    render(<LampScene {...base} overlay={<span>라벨</span>} />);
    expect(screen.getByText('라벨')).toBeTruthy();
  });

  it('hides the OLED box for an empty string', () => {
    suppressJsdomNotImplemented();
    const { container } = render(<LampScene {...base} oledText="" />);
    expect(container.querySelector('.font-mono')).toBeNull();
  });

  it('probes WebGL at most once across re-renders', () => {
    const spy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockImplementation((() => ({})) as unknown as HTMLCanvasElement['getContext']);
    const { rerender } = render(<LampScene {...base} />);
    for (let i = 1; i <= 4; i++) rerender(<LampScene {...base} pan={50 + i} tilt={90 + i} />);
    expect(spy.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it('falls back when getContext throws', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      throw new Error('boom');
    });
    render(<LampScene {...base} />);
    expect(screen.getByText(/3D 미리보기를 표시할 수 없어요/)).toBeTruthy();
  });

  it('server render yields the fallback markup', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => ({})) as unknown as HTMLCanvasElement['getContext'],
    );
    const html = renderToString(<LampScene {...base} />);
    expect(html).toContain('3D 미리보기를 표시할 수 없어요');
    expect(html).not.toContain('data-testid="canvas"');
  });
});

describe('Head spotlight target', () => {
  it('follows head tilt when parented under Head', () => {
    const world = (tilt: number) => {
      const head = new Group();
      head.position.set(0, 0.34, -0.05);
      head.rotation.x = tiltToRad(tilt);
      const target = new Object3D();
      target.position.set(0, -0.3, 0.4);
      head.add(target);
      head.updateMatrixWorld(true);
      return target.getWorldPosition(new Vector3());
    };
    expect(world(110).distanceTo(world(90))).toBeGreaterThan(0.05);
  });
});
