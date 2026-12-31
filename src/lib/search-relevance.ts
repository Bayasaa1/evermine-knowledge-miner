import type { SearchHit } from "@/components/search-results";

// Rank only the visible rows returned by the existing RPC. Equal scores retain its recency order.
export function rankSearchResults(hits: SearchHit[], query: string): SearchHit[] {
  const term = query.trim().toLowerCase();
  if (!term) return hits;
  const literal = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const whole = new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])${literal}(?![\\p{L}\\p{M}\\p{N}])`, "u");
  function score(hit: SearchHit) {
    const title = hit.title.trim().toLowerCase();
    const subtitle = hit.subtitle.toLowerCase();
    const tags = hit.tags.map((tag) => tag.toLowerCase());
    if (title === term) return 6;
    if (whole.test(title)) return 5;
    if (whole.test(subtitle)) return 4;
    if (tags.includes(term)) return 3;
    if (title.includes(term)) return 2;
    if (subtitle.includes(term) || tags.some((tag) => tag.includes(term))) return 1;
    return 0;
  }
  return hits.map((hit) => ({ hit, score: score(hit) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((row) => row.hit);
}

// Keep the first spelling in popularity order. The phone strip still uses the original rows.
export function desktopTopicIds(topics: Pick<SearchHit, "id" | "title">[], limit = Infinity) {
  const seen = new Set<string>();
  const ids = new Set<string>();
  for (const topic of topics) {
    if (ids.size >= limit) break;
    const key = topic.title.trim().replace(/\s+/g, " ").toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    ids.add(topic.id);
  }
  return ids;
}
