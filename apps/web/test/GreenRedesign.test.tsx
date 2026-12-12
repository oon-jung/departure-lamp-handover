import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { DEFAULT_CONFIG } from '@lamp/schema';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next/dynamic', () => ({
  default: () =>
    function Scene(props: { pan: number; led: number }) {
      return <div data-testid="config-scene" data-pan={props.pan} data-led={props.led} />;
    },
}));

import { useLampStore } from '@/store/useLampStore';
import { ChatPanel } from '@/features/chat/components/ChatPanel';
import { HomeQuickSettings } from '@/features/home/components/HomeQuickSettings';
import { ConfigPreview } from '@/features/simulate/components/ConfigPreview';

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useLampStore.getState().resetConfig();
  vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(true);
});
afterEach(() => vi.restoreAllMocks());

describe('Green redesign', () => {
  it('uses saved enabled items in quick settings, without leaking draft edits', () => {
    useLampStore.getState().setConfig({
      ...DEFAULT_CONFIG,
      items: DEFAULT_CONFIG.items.map((i) => ({ ...i, enabled: i.id !== 'keys' })),
    });
    useLampStore.getState().updateDraft((c) => ({ ...c, items: [] }));
    render(<HomeQuickSettings />);
    const items = screen.getByRole('link', { name: /준비할 물건/ });
    expect(items.getAttribute('href')).toBe('/customize/items');
    expect(items.textContent).toContain('지갑 · 우산');
    expect(items.textContent).not.toContain('열쇠');
    expect(screen.getByRole('link', { name: /가상 시뮬레이션/ }).getAttribute('href')).toBe(
      '/simulate',
    );
  });

  it('opens the home chat while typing, preserves text on close, and reopens it', () => {
    render(<ChatPanel variant="compact" />);
    fireEvent.change(screen.getByRole('textbox', { name: '메시지' }), {
      target: { value: '우산도 챙겨줘' },
    });
    const dialog = screen.getByRole('dialog', { name: 'AI 채팅' });
    expect(document.activeElement).toBe(within(dialog).getByRole('textbox', { name: '메시지' }));
    expect(
      (within(dialog).getByRole('textbox', { name: '메시지' }) as HTMLInputElement).value,
    ).toBe('우산도 챙겨줘');
    fireEvent.click(within(dialog).getByRole('button', { name: '대화 접기' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((screen.getByRole('textbox', { name: '메시지' }) as HTMLInputElement).value).toBe(
      '우산도 챙겨줘',
    );
    fireEvent.click(screen.getByRole('button', { name: '대화 전체 보기' }));
    expect(screen.getByRole('dialog', { name: 'AI 채팅' })).toBeTruthy();
  });

  it('keeps Korean IME composition in the original composer until committed', () => {
    render(<ChatPanel variant="compact" />);
    const input = screen.getByRole('textbox', { name: '메시지' });
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: '우' } });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.submit(input.closest('form')!);
    expect(useLampStore.getState().messages).toHaveLength(0);
    fireEvent.compositionEnd(input, { data: '우' });
    const dialog = screen.getByRole('dialog', { name: 'AI 채팅' });
    expect(
      (within(dialog).getByRole('textbox', { name: '메시지' }) as HTMLInputElement).value,
    ).toBe('우');
  });

  it('previews the passed draft values and leaves the saved config intact', () => {
    useLampStore.getState().setConfig(DEFAULT_CONFIG);
    const draft = {
      ...DEFAULT_CONFIG,
      calibration: {
        ...DEFAULT_CONFIG.calibration,
        pan: {
          ...DEFAULT_CONFIG.calibration.pan,
          slots: [25, 90, 150] as [number, number, number],
        },
      },
      behaviors: {
        ...DEFAULT_CONFIG.behaviors,
        missingItem: {
          ...DEFAULT_CONFIG.behaviors.missingItem,
          led: { ...DEFAULT_CONFIG.behaviors.missingItem.led, brightness: 67 },
        },
      },
    };
    render(<ConfigPreview config={draft} situation="missingItem" />);
    const scene = screen.getByTestId('config-scene');
    expect(scene.getAttribute('data-pan')).toBe('25');
    expect(scene.getAttribute('data-led')).toBe('67');
    expect(useLampStore.getState().config).toEqual(DEFAULT_CONFIG);
  });
});
