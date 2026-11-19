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

export async function logoutOwner(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } finally {
    await refreshOwnerSession();
  }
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
