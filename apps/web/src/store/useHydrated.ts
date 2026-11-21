'use client';

import { useSyncExternalStore } from 'react';
import { useLampStore } from './useLampStore';

function subscribe(onChange: () => void): () => void {
  return useLampStore.persist.onFinishHydration(onChange);
}

/** True once the persisted store has been restored on the client; false on the server and the first client render. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => useLampStore.persist.hasHydrated(), () => false);
}
