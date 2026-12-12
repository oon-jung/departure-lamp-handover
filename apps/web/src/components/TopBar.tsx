'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { ConnectionBadge } from './ConnectionBadge';

function pageLabel(path: string) {
  if (path === '/') return '홈';
  if (path.startsWith('/chat')) return 'AI 대화 설정';
  if (path.startsWith('/simulate')) return '가상 시뮬레이션';
  if (path.startsWith('/customize/items')) return '준비할 물건';
  if (path.startsWith('/customize/detail')) return '세부 설정';
  if (path.startsWith('/customize/summary')) return '전체 설정 확인';
  if (path.startsWith('/customize')) return '설정';
  if (path.startsWith('/apply')) return '램프 연결';
  return '소유자 로그인';
}

export function TopBar({ title, ownerSlot }: { title: string; ownerSlot?: ReactNode }) {
  const path = usePathname();
  return (
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 lg:px-12">
      <div className="flex items-center gap-2 text-[13px]">
        <span className="text-faint">{title}</span>
        <span aria-hidden="true" className="text-line">
          /
        </span>
        <span className="font-medium text-ink">{pageLabel(path)}</span>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <ConnectionBadge />
        {ownerSlot}
      </div>
    </header>
  );
}
