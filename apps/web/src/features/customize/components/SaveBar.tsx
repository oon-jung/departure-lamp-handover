'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { useLampStore } from '@/store/useLampStore';
import { selectConfigIssues, selectIsDirty } from '@/store/selectors';
import { useToast } from '../hooks/useToast';
import { ConfigIssues } from './ConfigIssues';

export function SaveBar() {
  const router = useRouter();
  const dirty = useLampStore(selectIsDirty);
  const draft = useLampStore((s) => s.draft);
  const saveDraft = useLampStore((s) => s.saveDraft);
  const discardDraft = useLampStore((s) => s.discardDraft);
  const showToast = useToast((s) => s.show);
  const hasIssues = selectConfigIssues(draft).length > 0;

  const cancel = () => {
    if (dirty) discardDraft();
    router.push('/customize');
  };
  const save = () => {
    if (dirty) {
      saveDraft();
      showToast('저장했어요');
    }
    router.push('/customize');
  };

  return (
    <div className="mt-6 flex flex-wrap items-start justify-between gap-4 border-t border-line pt-4">
      <div className="min-w-0 flex-1">
        <ConfigIssues />
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={cancel}>
          취소
        </Button>
        <Button variant="primary" disabled={hasIssues} onClick={save}>
          저장하고 설정 메인화면으로
        </Button>
      </div>
    </div>
  );
}
