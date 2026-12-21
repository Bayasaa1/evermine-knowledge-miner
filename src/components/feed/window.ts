// Every card is exactly one scrollport high. Preserve that geometry for deep links.
export function feedWindow(count: number, index: number) {
  const active = Math.min(Math.max(0, index), Math.max(0, count - 1));
  const start = Math.max(0, active - 3);
  const end = Math.min(count, active + 4);
  return { active, start, end };
}
export function preloadFor(active: boolean, next: boolean, saveData: boolean) {
  return active || (next && !saveData) ? "auto" : "metadata";
}
