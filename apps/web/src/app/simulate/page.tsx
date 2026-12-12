import { AppShell } from '@/components/AppShell';
import { SimulatePanel } from '@/features/simulate/components/SimulatePanel';

export default async function Page({ searchParams }: {
  searchParams: Promise<{ source?: string }>;
}) {
  const { source } = await searchParams;
  return (
    <AppShell title="나의 현관">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="page-title">가상 시뮬레이션</h1>
          <p className="text-[15px] text-muted">
            가상 램프에서 시선, 몸짓, LED 반응을 미리 확인해 보세요.
          </p>
        </div>
        <SimulatePanel previewProposal={source === 'proposal'} />
      </div>
    </AppShell>
  );
}
