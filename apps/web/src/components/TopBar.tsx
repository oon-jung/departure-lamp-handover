import type { ReactNode } from 'react';
import { ConnectionBadge } from './ConnectionBadge';

export function TopBar({ title, ownerSlot }: { title: string; ownerSlot?: ReactNode }) {
  return (
    <header className="flex min-h-16 items-center justify-between gap-3 border-b border-line bg-surface px-6">
      <p className="text-base font-semibold">{title}</p>
      <div className="flex items-center gap-3">
        <ConnectionBadge />
        {ownerSlot}
      </div>
    </header>
  );
}
