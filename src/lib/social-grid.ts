export const SOCIAL_PAGE_SIZE = 24;
export function socialGridPage<T>(items: readonly T[], page: number) {
  return items.slice(0, SOCIAL_PAGE_SIZE * Math.max(1, Math.floor(page)));
}
export function slideIndex(value: number, count: number) {
  return Math.max(0, Math.min(Math.max(0, count - 1), Math.round(Number.isFinite(value) ? value : 0)));
}
