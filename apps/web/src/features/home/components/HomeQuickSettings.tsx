'use client';

import Link from 'next/link';
import { DesignIcon, type DesignIconName } from '@/components/DesignIcon';
import { useLampStore } from '@/store/useLampStore';
import { useHydrated } from '@/store/useHydrated';
import { selectEnabledItems } from '@/store/selectors';

export function HomeQuickSettings() {
  const config = useLampStore((s) => s.config);
  const hydrated = useHydrated();
  const names =
    hydrated && config
      ? selectEnabledItems(config)
          .map((i) => i.label)
          .join(' · ')
      : '';
  const rows: { href: string; icon: DesignIconName; title: string; description: string }[] = [
    {
      href: '/customize/items',
      icon: 'key',
      title: '준비할 물건',
      description: names || '매일 챙길 물건 정하기',
    },
    {
      href: '/customize/detail',
      icon: 'settings',
      title: '세부 설정',
      description: '몸짓 · 조명 · 속도',
    },
    {
      href: '/simulate',
      icon: 'simulation',
      title: '가상 시뮬레이션',
      description: '설정한 반응 미리 보기',
    },
  ];
  return (
    <nav aria-label="빠른 설정" className="min-w-0">
      <p className="mb-1 text-xs text-faint">Quick settings</p>
      {rows.map((row) => (
        <Link
          key={row.href}
          href={row.href}
          className="flex min-h-[76px] items-center gap-4 border-b border-line py-4 transition hover:text-accent"
        >
          <DesignIcon name={row.icon} size={17} className="text-accent" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium">{row.title}</span>
            <span className="block break-words text-[13px] text-muted">{row.description}</span>
          </span>
          <DesignIcon name="arrow-right" size={16} className="text-faint" />
        </Link>
      ))}
    </nav>
  );
}
