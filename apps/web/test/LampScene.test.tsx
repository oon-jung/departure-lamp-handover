import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('@react-three/fiber', () => ({
  Canvas: () => <div data-testid="canvas" />,
  useFrame: () => {},
}));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null }));

import { LampScene, type LampSceneProps } from '@/features/simulate/components/LampScene';

const base: LampSceneProps = {
  pan: 90,
  tilt: 90,
  led: 0,
  remaining: [true, true, true],
  doorOpen: false,
  itemLabels: ['Wallet', 'Keys', 'Umbrella'],
  oledText: null,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('LampScene', () => {
  it('renders the fallback when WebGL is unavailable', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<LampScene {...base} />);
    expect(screen.getByText(/3D 미리보기를 표시할 수 없어요/)).toBeTruthy();
    expect(screen.queryByTestId('canvas')).toBeNull();
  });

  it('renders the canvas when WebGL is available', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => ({})) as unknown as HTMLCanvasElement['getContext'],
    );
    render(<LampScene {...base} />);
    expect(await screen.findByTestId("canvas")).toBeTruthy();
    expect(screen.queryByText(/3D 미리보기를 표시할 수 없어요/)).toBeNull();
  });

  it('shows OLED text only when present', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(<LampScene {...base} oledText={'Missing:\nKeys'} />);
    expect(screen.getByText(/Missing:/)).toBeTruthy();
    rerender(<LampScene {...base} oledText={null} />);
    expect(screen.queryByText(/Missing:/)).toBeNull();
  });

  it('renders overlay content', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<LampScene {...base} overlay={<span>라벨</span>} />);
    expect(screen.getByText('라벨')).toBeTruthy();
  });
});
