// src/components/loading/loadingGate.js
//
// "Something is still loading." Anything that makes the visitor wait calls `useLoadingGate()` (or `holdLoading()`)
// while it does; the loading screen (LoadingOverlay, mounted once in _app.jsx) is up whenever at least one hold is
// active, and spins away when the last one is released. A module-level store, so it works from inside a <Canvas>
// (a different React root) as well as from ordinary components.
import { useEffect } from 'react';

let holds = 0;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

/** For useSyncExternalStore. */
export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const getHolds = () => holds;
export const getServerHolds = () => 0;

/** Start holding the loading screen up. Returns the function that lets go (safe to call twice). */
export function holdLoading() {
  holds += 1;
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    emit();
  };
}

/** Hold the loading screen up while `active` is true and this component is mounted. */
export function useLoadingGate(active = true) {
  useEffect(() => (active ? holdLoading() : undefined), [active]);
}
