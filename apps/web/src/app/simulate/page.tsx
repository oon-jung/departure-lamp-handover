import { AppShell } from '@/components/AppShell';
import { SimulatePanel } from '@/features/simulate/components/SimulatePanel';

export default function Page() {
  return (
    <AppShell title="나의 현관">
      <SimulatePanel />
    </AppShell>
  );
}
