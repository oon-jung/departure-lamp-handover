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
    <div className="sticky bottom-16 z-10 mt-0 flex flex-wrap items-center justify-between gap-4 border-t border-line bg-bg/95 py-4 backdrop-blur-md lg:bottom-4">
      <div className="min-w-0 flex-1">
        <ConfigIssues />
        {dirty && !hasIssues ? (
          <p className="inline-flex items-center gap-2 text-xs font-medium text-warn">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-warn" />
            저장하지 않은 변경사항이 있어요
          </p>
        ) : null}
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
