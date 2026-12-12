import { AppShell } from '@/components/AppShell';
import { ChatPanel } from '@/features/chat/components/ChatPanel';

export default function Page() {
  return (
    <AppShell title="나의 현관">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="page-title">AI 대화 설정</h1>
          <p className="text-[15px] text-muted">
            원하는 내용을 입력하고 추천 설정을 확인하세요.
          </p>
        </div>
        <ChatPanel variant="full" />
      </div>
    </AppShell>
  );
}
