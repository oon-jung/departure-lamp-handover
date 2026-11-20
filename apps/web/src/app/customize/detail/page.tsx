import { Suspense } from 'react';
import { AppShell } from '@/components/AppShell';
import { DetailTabs } from '@/features/customize/components/DetailTabs';

export default function Page() {
  return (
    <AppShell title="나의 현관">
      <Suspense fallback={null}>
        <DetailTabs />
      </Suspense>
    </AppShell>
  );
}
