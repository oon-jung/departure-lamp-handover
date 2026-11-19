'use client';

import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { useLampStore } from '@/store/useLampStore';
import { selectEnabledItems } from '@/store/selectors';

export function ItemsCard() {
  const config = useLampStore((s) => s.config);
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
      <Link
        href="/customize/items"
        className="inline-flex min-h-[44px] items-center justify-center rounded-card border border-line bg-surface px-4 text-sm font-semibold hover:bg-soft"
      >
        준비 항목 변경
      </Link>
    </Card>
  );
}
