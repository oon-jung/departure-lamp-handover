import { AppShell } from '@/components/AppShell';
import { SettingsHub } from '@/features/customize/components/SettingsHub';

export default function Page() {
  return (
    <AppShell title="나의 현관">
      <SettingsHub />
    </AppShell>
  );
}
