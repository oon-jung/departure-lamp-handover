'use client';

import Link from 'next/link';
import { DesignIcon, type DesignIconName } from '@/components/DesignIcon';
import { LINK_PRIMARY_ON_DARK, LINK_SECONDARY_ON_DARK } from '@/components/ui/linkStyles';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';
import { selectEnabledItems } from '@/store/selectors';

const ITEM_ICON: Record<string, DesignIconName> = {
  keys: 'key',
  wallet: 'wallet',
  umbrella: 'umbrella',
};

export function ItemsCard() {
  const hydrated = useHydrated();
  const config = useLampStore((s) => s.config);
  if (!hydrated) return <div className="h-40 animate-pulse rounded-card bg-soft" />;
  const items = config ? selectEnabledItems(config) : [];
  return (
    <section className="rounded-card bg-forest/95 p-4 text-on-dark">
      <p className="text-xs text-on-dark-muted">Objects</p>
      <h2 className="mt-1 mb-2 text-[15px] font-bold">챙길 물건</h2>
      {config === null ? (
        <div className="border-t border-on-dark/15 pt-4">
          <p className="text-sm">아직 챙길 물건이 없어요</p>
          <p className="mt-1 text-xs text-on-dark-muted">
            대화로 간편하게 정하거나 직접 물건을 추가해 보세요.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link className={LINK_PRIMARY_ON_DARK} href="/chat">
              대화로 정하기
            </Link>
            <Link className={LINK_SECONDARY_ON_DARK} href="/customize/items">
              직접 설정
            </Link>
          </div>
        </div>
      ) : (
        <>
          <ol className="divide-y divide-on-dark/15 border-y border-on-dark/15">
            {items.map((item, index) => (
              <li
                key={item.switchIndex}
                className="flex min-h-11 items-center gap-2.5 py-2 text-[13px]"
              >
                <span className="w-4 text-xl font-medium tabular-nums text-gold">{index + 1}</span>
                <DesignIcon
                  name={ITEM_ICON[item.id] ?? 'key'}
                  size={15}
                  className="text-on-dark-muted"
                />
                <span className="min-w-0 flex-1 break-words font-medium">{item.label}</span>
                <span className="shrink-0 text-xs text-on-dark-muted">
                  받침판 {item.switchIndex + 1}
                </span>
              </li>
            ))}
          </ol>
          {items.length === 0 && (
            <p className="py-3 text-sm text-on-dark-muted">알림을 켠 물건이 없어요.</p>
          )}
          <Link href="/customize/items" className={`${LINK_SECONDARY_ON_DARK} mt-3 w-full`}>
            준비 항목 변경
            <DesignIcon name="arrow-right" size={16} />
          </Link>
        </>
      )}
    </section>
  );
}
