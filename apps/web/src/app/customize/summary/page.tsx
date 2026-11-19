import { AppShell } from '@/components/AppShell';
import { SettingsSummary } from '@/features/customize/components/SettingsSummary';

export default function Page() {
  return (
    <AppShell title="나의 현관">
      <SettingsSummary />
    </AppShell>
  );
}
