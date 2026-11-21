import Link from 'next/link';
import { Card } from './Card';
import { LINK_SECONDARY } from './linkStyles';

export interface EmptyStateProps {
  title: string;
  description?: string;
  links: readonly { href: string; label: string }[];
}

export function EmptyState({ title, description, links }: EmptyStateProps) {
  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className={LINK_SECONDARY}>
            {l.label}
          </Link>
        ))}
      </div>
    </Card>
  );
}
