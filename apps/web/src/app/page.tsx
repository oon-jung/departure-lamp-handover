import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { HomePreview } from '@/features/home/components/HomePreview';
import { ItemsCard } from '@/features/home/components/ItemsCard';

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
        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-bold">AI 채팅</h2>
          <p className="max-w-md rounded-card bg-soft p-4 text-sm">
            오늘은 어떤 걸 챙겨드릴까요? 자주 잊는 물건을 말해 주세요.
          </p>
          <Link href="/chat" className="inline-flex min-h-[44px] items-center self-start px-1 text-sm font-semibold text-accent underline">
            대화창 열기
          </Link>
        </Card>
      </div>
    </AppShell>
  );
}
