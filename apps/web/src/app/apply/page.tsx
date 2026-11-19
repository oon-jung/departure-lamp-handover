'use client';

import { AppShell } from '@/components/AppShell';
import { OwnerGate } from '@/features/auth/components/OwnerGate';
import { useOwnerSession } from '@/features/auth/hooks/useOwnerSession';
import { ApplySteps } from '@/features/apply/components/ApplySteps';

export default function Page() {
  const { owner } = useOwnerSession();
  return (
    <AppShell title="나의 현관">{owner === false ? <OwnerGate /> : <ApplySteps />}</AppShell>
  );
}
