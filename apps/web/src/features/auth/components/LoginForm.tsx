'use client';

import { useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { useOwnerSession } from '../hooks/useOwnerSession';

const MESSAGES: Record<number, string> = {
  401: '비밀번호가 맞지 않아요',
  429: '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.',
  503: '소유자 비밀번호가 아직 설정되지 않았어요.',
};

function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/apply';
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { refresh } = useOwnerSession();
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.status === 204) {
        await refresh();
        router.push(safeNext(params.get('next')));
        return;
      }
      setError(MESSAGES[res.status] ?? '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } catch {
      setError('로그인하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="mt-4 flex max-w-sm flex-col gap-3">
      <label htmlFor="owner-password" className="text-sm font-medium">
        비밀번호
      </label>
      <input
        id="owner-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="min-h-[44px] rounded-card border border-line bg-surface px-3 text-base"
      />
      <div role="alert" className="min-h-5 text-sm text-error">
        {error}
      </div>
      <Button type="submit" disabled={submitting || password.length === 0}>
        로그인
      </Button>
    </form>
  );
}
