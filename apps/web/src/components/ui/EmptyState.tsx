import Link from 'next/link';
import { LampLogoIcon } from '@/components/Icons';
import { Card } from './Card';
import { LINK_PRIMARY, LINK_SECONDARY } from './linkStyles';

export interface EmptyStateProps {
  title: string;
  description?: string;
  links: readonly { href: string; label: string }[];
}

export function EmptyState({ title, description, links }: EmptyStateProps) {
  return (
    <Card className="flex flex-col justify-between gap-5 border-dashed bg-surface/80">
      <div className="flex items-start gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-soft text-accent">
          <LampLogoIcon size={20} />
        </span>
        <div>
          <h2 className="text-lg font-bold tracking-tight">{title}</h2>
          {description ? (
            <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-2.5">
        {links.map((l, idx) => (
          <Link key={l.href} href={l.href} className={idx === 0 ? LINK_PRIMARY : LINK_SECONDARY}>
            {l.label}
          </Link>
        ))}
      </div>
    </Card>
  );
}
