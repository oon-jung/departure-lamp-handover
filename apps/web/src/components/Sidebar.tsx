'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const NAV_ITEMS = [
  { href: '/', label: '홈' },
  { href: '/chat', label: '대화창' },
  { href: '/customize', label: '설정' },
  { href: '/simulate', label: '미리보기' },
] as const;

function isCurrent(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export interface SidebarProps {
  onNavigate(href: string): void;
}

export function Sidebar({ onNavigate }: SidebarProps) {
  const pathname = usePathname();

  const renderItem = (item: (typeof NAV_ITEMS)[number], className: string) => {
    const current = isCurrent(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={current ? 'page' : undefined}
        data-tutorial={`nav:${item.href}`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // let the browser open new tabs
          e.preventDefault();
          onNavigate(item.href);
        }}
        className={`${className} ${current ? 'bg-soft font-semibold text-accent' : 'text-muted hover:bg-soft'}`}
      >
        {item.label}
      </Link>
    );
  };

  return (
    <>
      <aside className="hidden w-56 shrink-0 flex-col justify-between border-r border-line bg-surface p-5 lg:flex">
        <div>
          <div className="mb-8">
            <p className="text-lg font-bold">출발 도우미 램프</p>
            <p className="text-xs tracking-widest text-muted">PERSONAL DEPARTURE</p>
          </div>
          <nav aria-label="주 메뉴" className="flex flex-col gap-1">
            {NAV_ITEMS.map((i) =>
              renderItem(i, 'flex min-h-[44px] items-center rounded-card px-3 text-sm'),
            )}
          </nav>
        </div>
        <p className="text-xs text-muted">작은 몸짓으로 가벼운 출발을.</p>
      </aside>
      <nav
        aria-label="주 메뉴"
        className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {NAV_ITEMS.map((i) =>
          renderItem(i, 'flex min-h-[44px] flex-1 items-center justify-center text-xs'),
        )}
      </nav>
    </>
  );
}
