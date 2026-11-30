/** Select only a real episode in this project; never wrap or mutate its order. */
export function selectProjectEpisode<T extends { id: string; projectId?: string | null }>(
  episodes: readonly T[], projectId: string | null | undefined, index: number,
): T | undefined {
  if (!projectId || !Number.isInteger(index) || index < 0) return undefined;
  const target = episodes[index];
  return target?.projectId === projectId ? target : undefined;
}