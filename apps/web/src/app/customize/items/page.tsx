import { AppShell } from '@/components/AppShell';
import { ItemsPanel } from '@/features/customize/components/ItemsPanel';

export default function Page() {
  return (
    <AppShell title="나의 현관">
      <ItemsPanel />
    </AppShell>
  );
}
