import { AppShell } from '@/components/AppShell';
import { ChatPanel } from '@/features/chat/components/ChatPanel';
import { HomePreview } from '@/features/home/components/HomePreview';
import { ItemsCard } from '@/features/home/components/ItemsCard';
import { TutorialRestart } from '@/features/tutorial/components/TutorialCoach';

export default function Home() {
  return (
    <AppShell title="나의 현관">
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-4xl font-bold">오늘도, 빠짐없이.</h1>
          <p className="mt-2 text-muted">램프와 함께 나갈 준비를 해보세요.</p>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <HomePreview />
          <ItemsCard />
        </div>
        <ChatPanel variant="compact" />
        <TutorialRestart />
      </div>
    </AppShell>
  );
}
