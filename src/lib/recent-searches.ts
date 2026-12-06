export const RECENT_SEARCHES_KEY = "evermind.recentSearches";

export function recentSearches(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.filter((term): term is string => {
    if (typeof term !== "string" || !term.trim()) return false;
    const key = term.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map((term) => term.trim()).slice(0, 6);
}

export function rememberSearch(previous: string[], term: string): string[] {
  return recentSearches([term, ...previous]);
}