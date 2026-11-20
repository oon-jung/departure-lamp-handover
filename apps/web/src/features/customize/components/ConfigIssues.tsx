'use client';

import { useLampStore } from '@/store/useLampStore';
import { selectConfigIssues } from '@/store/selectors';
import { describeIssue } from '@/lib/labels';

export function ConfigIssues() {
  const draft = useLampStore((s) => s.draft);
  const issues = selectConfigIssues(draft);
  if (issues.length === 0) return null;
  const sentences = Array.from(new Set(issues.map((i) => describeIssue(i))));
  return (
    <ul role="alert" className="flex flex-col gap-1 text-sm text-error">
      {sentences.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  );
}
