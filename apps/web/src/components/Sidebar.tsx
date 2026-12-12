'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DesignIcon, type DesignIconName } from './DesignIcon';
import { GuardedLink } from './NavigationGuard';
import { useDeviceStore } from '@/store/useDeviceStore';

export const NAV_ITEMS = [
  { href: '/', label: '홈', icon: 'home' as DesignIconName },
  { href: '/chat', label: '대화창', icon: 'chat' as DesignIconName },
  { href: '/customize', label: '설정', icon: 'settings' as DesignIconName },
  { href: '/simulate', label: '가상 시뮬레이션', icon: 'simulation' as DesignIconName },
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
  const connected = useDeviceStore((s) => s.status === 'connected');

  const renderDesktopItem = (item: (typeof NAV_ITEMS)[number]) => {
    const current = isCurrent(pathname, item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={current ? 'page' : undefined}
        data-tutorial={`nav:${item.href}`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          onNavigate(item.href);
        }}
        className={`group relative flex min-h-[44px] items-center gap-3 rounded-lg px-4 text-[15px] transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 ${
          current
            ? 'bg-soft font-bold text-accent before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-sm before:bg-accent'
            : 'text-muted hover:bg-soft/60 hover:text-ink'
        }`}
      >
        <DesignIcon name={item.icon} className={current ? 'text-accent' : 'text-muted'} />
        <span>{item.label}</span>
      </Link>
    );
  };

  const renderMobileItem = (item: (typeof NAV_ITEMS)[number]) => {
    const current = isCurrent(pathname, item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={current ? 'page' : undefined}
        data-tutorial={`nav:${item.href}`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          onNavigate(item.href);
        }}
        className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[11px] transition ${
          current ? 'font-semibold text-accent' : 'text-muted hover:text-ink'
        }`}
      >
        <DesignIcon name={item.icon} size={18} />
        <span>{item.label}</span>
      </Link>
    );
  };

  return (
    <>
      <aside className="hidden w-[248px] shrink-0 flex-col justify-between border-r border-line bg-surface px-6 pt-8 pb-7 lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div>
          <GuardedLink
            href="/"
            aria-label="출발 도우미 홈"
            className="mb-12 flex min-h-11 items-center gap-2.5 text-forest"
          >
            <DesignIcon name="lamp-mark" size={28} />
            <span>
              <span className="block text-[17px] font-bold tracking-tight">출발 도우미</span>
              <span className="block text-[11px] text-faint">Departure Lamp</span>
            </span>
          </GuardedLink>
          <nav aria-label="주 메뉴" className="flex flex-col gap-1">
            {NAV_ITEMS.map(renderDesktopItem)}
          </nav>
        </div>
        <div>
          <GuardedLink
            href="/apply"
            className="mb-5 flex flex-col gap-2.5 rounded-card bg-bg p-4 text-[13px] transition hover:bg-soft/50"
          >
            <span className="text-xs text-faint">Device</span>
            <span className="text-[15px] font-medium">
              램프 · {connected ? '연결됨' : '연결 안 됨'}
            </span>
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              {connected ? '실물 램프 모드' : '시뮬레이션 모드'}
            </span>
            <span className="text-muted">
              {connected
                ? '연결된 램프에 설정을 적용해 보세요.'
                : 'USB로 연결하면 자동으로 인식해요.'}
            </span>
          </GuardedLink>
          <p className="text-xs text-faint">작은 몸짓으로, 가벼운 출발을.</p>
        </div>
      </aside>
      <nav
        aria-label="주 메뉴"
        className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line/90 bg-surface/95 px-2 py-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden"
      >
        {NAV_ITEMS.map(renderMobileItem)}
      </nav>
    </>
  );
}
