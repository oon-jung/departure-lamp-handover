'use client';

import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LINK_SECONDARY } from '@/components/ui/linkStyles';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';
import { selectEnabledItems } from '@/store/selectors';

export function ItemsCard() {
  const hydrated = useHydrated();
  const config = useLampStore((s) => s.config);
  if (!hydrated) return <div className="h-40 rounded-card bg-soft" />;
  if (config === null) {
    return (
      <EmptyState
        title="아직 챙길 물건이 없어요"
        links={[
          { href: '/chat', label: '대화로 정하기' },
          { href: '/customize/items', label: '직접 설정' },
        ]}
      />
    );
  }
  const items = selectEnabledItems(config);
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-bold">챙길 물건</h2>
      <ol className="flex flex-col gap-2">
        {items.map((item, i) => (
          <li key={item.id} className="text-sm">
            {i + 1}. {item.label} · 받침판 {item.switchIndex + 1}
          </li>
        ))}
      </ol>
      <Link href="/customize/items" className={LINK_SECONDARY}>
        준비 항목 변경
      </Link>
    </Card>
  );
}
