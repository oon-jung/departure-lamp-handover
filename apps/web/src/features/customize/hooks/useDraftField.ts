import { useCallback } from 'react';
import type { LampConfig } from '@lamp/schema';
import { useLampStore } from '@/store/useLampStore';

type Path = readonly (string | number)[];

function getIn(root: unknown, path: Path): unknown {
  return path.reduce<unknown>((acc, key) => (acc as Record<string | number, unknown>)?.[key], root);
}

function setIn<T>(node: T, path: Path, value: unknown): T {
  if (path.length === 0) return value as T;
  const [key, ...rest] = path;
  if (Array.isArray(node)) {
    const copy = node.slice();
    copy[key as number] = setIn(copy[key as number], rest, value);
    return copy as unknown as T;
  }
  const obj = node as Record<string, unknown>;
  return { ...obj, [key]: setIn(obj[key as string], rest, value) } as T;
}

/** draft의 경로 하나를 읽고 쓰는 슬라이더·입력 바인딩 헬퍼. 값의 원본은 항상 draft다. */
export function useDraftField<T = number>(path: Path): [T, (next: T) => void] {
  const key = path.join('.');
  const value = useLampStore((s) => getIn(s.draft, path) as T);
  const updateDraft = useLampStore((s) => s.updateDraft);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const set = useCallback((next: T) => updateDraft((c: LampConfig) => setIn(c, path, next)), [key, updateDraft]);
  return [value, set];
}
