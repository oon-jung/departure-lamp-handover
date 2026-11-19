import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  usePathname: () => '/login',
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { OwnerGate } from '@/features/auth/components/OwnerGate';
import { OwnerBadge } from '@/features/auth/components/OwnerBadge';
import { resetOwnerSession } from '@/features/auth/hooks/useOwnerSession';

const mockSession = (owner: boolean) => {
  resetOwnerSession();
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ owner })));
};

describe('OwnerGate', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders the notice and preview link', () => {
    render(<OwnerGate />);
    expect(screen.getByText('소유자 인증')).toBeTruthy();
    expect(
      screen.getByText('실물 램프 전송은 소유자만 할 수 있어요. 방문자는 가상 램프로 체험할 수 있어요'),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: '미리보기로' }).getAttribute('href')).toBe('/simulate');
  });

  it('OwnerBadge shows 소유자 when owner', async () => {
    mockSession(true);
    render(<OwnerBadge />);
    await waitFor(() => expect(screen.getByText('소유자')).toBeTruthy());
    expect(screen.getByRole('button', { name: '로그아웃' })).toBeTruthy();
  });

  it('OwnerBadge shows the login link when not owner', async () => {
    mockSession(false);
    render(<OwnerBadge />);
    const link = await screen.findByRole('link', { name: '소유자 로그인' });
    expect(link.getAttribute('href')).toBe('/login');
  });
});
