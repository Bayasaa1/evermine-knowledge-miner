export function isStoryActive(expiresAt: string, now = new Date()): boolean {
  const expiry = new Date(expiresAt).getTime();
  return Number.isFinite(expiry) && expiry > now.getTime();
}

export function adjacentStoryIndex(current: number, direction: -1 | 1, count: number): number {
  if (count <= 0) return -1;
  return Math.min(count - 1, Math.max(0, current + direction));
}
