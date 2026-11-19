'use client';

import { useEffect } from 'react';
import { AppShell } from '@/components/AppShell';
import { OwnerGate } from '@/features/auth/components/OwnerGate';
import { useOwnerSession } from '@/features/auth/hooks/useOwnerSession';
import { ApplySteps } from '@/features/apply/components/ApplySteps';

export default function Page() {
  const { owner, refresh } = useOwnerSession();
  // a cached `false` can be stale (owner logged in elsewhere); the proxy already let us through
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return (
    <AppShell title="나의 현관">{owner === false ? <OwnerGate loginHref="/login?next=%2Fapply" /> : <ApplySteps />}</AppShell>
  );
}
