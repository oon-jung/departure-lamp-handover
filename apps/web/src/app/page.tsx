import { AppShell } from '@/components/AppShell';
import { ChatPanel } from '@/features/chat/components/ChatPanel';
import { HomePreview } from '@/features/home/components/HomePreview';
import { HomeQuickSettings } from '@/features/home/components/HomeQuickSettings';
import { HomeStatus } from '@/features/home/components/HomeStatus';
import { TutorialRestart } from '@/features/tutorial/components/TutorialCoach';

export default function Home() {
  return (
    <AppShell title="나의 현관">
      <div className="flex flex-col gap-7">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <h1 className="text-[32px] leading-tight font-bold tracking-[-1.5px] text-forest sm:text-[44px] sm:tracking-[-2px]">오늘도, 빠짐없이.</h1>
            <p className="mt-2 text-[15px] text-muted">램프와 함께 나갈 준비를 해보세요.</p>
          </div>
          <HomeStatus />
        </div>
        <HomePreview />
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <ChatPanel variant="compact" />
          <HomeQuickSettings />
        </div>
        <TutorialRestart />
      </div>
    </AppShell>
  );
}
