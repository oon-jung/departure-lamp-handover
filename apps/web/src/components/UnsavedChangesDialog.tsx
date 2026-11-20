'use client';

import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

export interface UnsavedChangesDialogProps {
  open: boolean;
  onStay(): void;
  onDiscard(): void;
}

export function UnsavedChangesDialog({ open, onStay, onDiscard }: UnsavedChangesDialogProps) {
  return (
    <Dialog open={open} title="저장하지 않은 변경이 있어요" onClose={onStay}>
      <p className="mb-5 text-sm text-muted">지금 나가면 수정한 내용이 사라져요.</p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onStay}>
          계속 수정
        </Button>
        <Button onClick={onDiscard}>변경 버리기</Button>
      </div>
    </Dialog>
  );
}
