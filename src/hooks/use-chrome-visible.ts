import { useSyncExternalStore } from "react";

// Feed cards and the app shell read the same snapshot, including on remount.
let visible = true;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function setChromeVisible(next: boolean) {
  if (typeof window === "undefined" || visible === next) return;
  visible = next;
  listeners.forEach((listener) => listener());
}
export function useChromeVisible() {
  return useSyncExternalStore(
    subscribe,
    () => visible,
    () => true,
  );
}
