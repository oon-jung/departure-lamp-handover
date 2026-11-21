import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { DEFAULT_CONFIG } from '@lamp/schema';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ItemsCard } from '@/features/home/components/ItemsCard';
import { useLampStore } from '@/store/useLampStore';

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useLampStore.getState().resetConfig();
  vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ItemsCard', () => {
  it('shows the empty state with two links when unconfigured', () => {
    render(<ItemsCard />);
    expect(screen.getByText('아직 챙길 물건이 없어요')).toBeTruthy();
    expect(screen.getByRole('link', { name: '대화로 정하기' }).getAttribute('href')).toBe('/chat');
    expect(screen.getByRole('link', { name: '직접 설정' }).getAttribute('href')).toBe('/customize/items');
  });

  it('lists the enabled items when configured', () => {
    useLampStore.getState().setConfig(DEFAULT_CONFIG);
    render(<ItemsCard />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByRole('link', { name: '준비 항목 변경' })).toBeTruthy();
    expect(screen.queryByText('아직 챙길 물건이 없어요')).toBeNull();
  });

  it('renders the skeleton before hydration', () => {
    vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(false);
    const { container } = render(<ItemsCard />);
    expect(container.querySelector('.h-40')).toBeTruthy();
    expect(screen.queryByText('아직 챙길 물건이 없어요')).toBeNull();
  });
});
