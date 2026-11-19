'use client';

import { useSyncExternalStore } from 'react';

// Tiny module-level store so the TopBar badge and /login agree without a reload.
let owner: boolean | null = null;
let inflight: Promise<void> | null = null;
let started = false;
const listeners = new Set<() => void>();

function set(next: boolean | null) {
  if (owner === next) return;
  owner = next;
  listeners.forEach((l) => l());
}

export function refreshOwnerSession(): Promise<void> {
  started = true;
  inflight ??= fetch('/api/auth/session', { cache: 'no-store' })
    .then((r) => r.json() as Promise<{ owner?: boolean }>)
    .then((j) => set(j.owner === true))
    .catch(() => set(false))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Full navigation so protected content unmounts; replaceable in tests. */
export const navigation = {
  assign: (path: string) => window.location.assign(path),
};

export async function logoutOwner(): Promise<void> {
  let ok = false;
  try {
    ok = (await fetch('/api/auth/logout', { method: 'POST' })).ok;
  } finally {
    await refreshOwnerSession();
  }
  if (ok) navigation.assign('/');
}

/** Test helper: forget cached state. */
export function resetOwnerSession(): void {
  owner = null;
  inflight = null;
  started = false;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!started) void refreshOwnerSession();
  return () => {
    listeners.delete(cb);
  };
}

export function useOwnerSession() {
  const value = useSyncExternalStore(
    subscribe,
    () => owner,
    () => null,
  );
  return { owner: value, refresh: refreshOwnerSession, logout: logoutOwner };
}
