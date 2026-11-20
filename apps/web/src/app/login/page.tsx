import { Suspense } from 'react';
import { AppShell } from '@/components/AppShell';
import { OwnerGate } from '@/features/auth/components/OwnerGate';
import { LoginForm } from '@/features/auth/components/LoginForm';

export default function Page() {
  return (
    <AppShell title="나의 현관">
      <OwnerGate />
      <Suspense>
        <LoginForm />
      </Suspense>
    </AppShell>
  );
}
