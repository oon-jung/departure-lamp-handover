import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const push = vi.fn();
let nextParam: string | null = null;
vi.mock('next/navigation', () => ({
  usePathname: () => '/login',
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(nextParam === null ? '' : { next: nextParam }),
}));

import { OwnerGate } from '@/features/auth/components/OwnerGate';
import { OwnerBadge } from '@/features/auth/components/OwnerBadge';
import { LoginForm } from '@/features/auth/components/LoginForm';
import { navigation, resetOwnerSession } from '@/features/auth/hooks/useOwnerSession';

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

  it('shows an owner login link when loginHref is given', () => {
    render(<OwnerGate loginHref="/login?next=%2Fapply" />);
    expect(screen.getByRole('link', { name: '소유자 로그인' }).getAttribute('href')).toBe('/login?next=%2Fapply');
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

  it('OwnerBadge logout posts and leaves the page with a full navigation', async () => {
    resetOwnerSession();
    const fetchMock = vi.fn(async (url: string) =>
      url === '/api/auth/logout' ? new Response(null, { status: 204 }) : Response.json({ owner: true }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const assign = vi.spyOn(navigation, 'assign').mockImplementation(() => {});
    render(<OwnerBadge />);
    fireEvent.click(await screen.findByRole('button', { name: '로그아웃' }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/'));
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' });
    assign.mockRestore();
  });
});

describe('LoginForm navigation', () => {
  beforeEach(() => {
    push.mockClear();
    resetOwnerSession();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url === '/api/auth/login' ? new Response(null, { status: 204 }) : Response.json({ owner: true }),
      ),
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const submit = async (next: string | null) => {
    nextParam = next;
    render(<LoginForm />);
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'pw' } });
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    return push.mock.calls[0][0];
  };

  it('follows a same-origin next', async () => {
    expect(await submit('/customize/items')).toBe('/customize/items');
  });

  it.each(['/%0A/evil.example', '/%09/evil.example', '/\\\\evil.example', '//evil.example', 'https://evil.example'].map((v) => decodeURIComponent(v)))(
    'falls back to /apply for %j',
    async (bad) => {
      expect(await submit(bad)).toBe('/apply');
    },
  );
});
