'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useOwnerSession } from '../hooks/useOwnerSession';

export function OwnerBadge() {
  const { owner, logout } = useOwnerSession();
  if (owner === null) return null;
  if (owner) {
    return (
      <div className="flex items-center gap-2">
        <Badge tone="ready">소유자</Badge>
        <Button variant="ghost" onClick={() => void logout()}>
          로그아웃
        </Button>
      </div>
    );
  }
  return (
    <Link
      href="/login"
      className="inline-flex min-h-[44px] items-center px-2 text-sm text-muted hover:text-ink"
    >
      소유자 로그인
    </Link>
  );
}
