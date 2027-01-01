import { MAX_ASSISTANT_MINDS } from "./assistant-hub";

export const MAX_TEAM_TRAY_MINDS = 3;

export type TeamTrayMember = {
  mindId: string;
  name: string;
  image?: string | null;
};

/**
 * Adds or removes a Mind from the lightweight Reels Team tray.
 * Deduplicates by mindId and enforces MAX_TEAM_TRAY_MINDS.
 */
export function toggleTeamTrayMember(
  current: readonly TeamTrayMember[],
  member: TeamTrayMember,
  max = MAX_TEAM_TRAY_MINDS,
): { next: TeamTrayMember[]; added: boolean; limitReached: boolean } {
  const id = member.mindId.trim();
  if (!id) return { next: [...current], added: false, limitReached: false };
  if (current.some((item) => item.mindId === id)) {
    return {
      next: current.filter((item) => item.mindId !== id),
      added: false,
      limitReached: false,
    };
  }
  if (current.length >= max) {
    return { next: [...current], added: false, limitReached: true };
  }
  return {
    next: [
      ...current,
      {
        mindId: id,
        name: member.name.trim() || "Mind",
        ...(member.image ? { image: member.image } : {}),
      },
    ],
    added: true,
    limitReached: false,
  };
}

/**
 * Parses ?mindId= and ?mindIds= query parameters for /chats/assistant handoffs.
 * Deduplicates, strips blanks, and caps at MAX_ASSISTANT_MINDS.
 */
export function parseAssistantMindSearch(
  search: { mindId?: string; mindIds?: string },
  max = MAX_ASSISTANT_MINDS,
): string[] {
  const raw: string[] = [];
  if (typeof search.mindId === "string") raw.push(search.mindId);
  if (typeof search.mindIds === "string") raw.push(...search.mindIds.split(","));
  const out: string[] = [];
  for (const part of raw) {
    const id = part.trim();
    if (!id || id.length > 160 || out.includes(id)) continue;
    out.push(id);
    if (out.length >= max) break;
  }
  return out;
}

/** Builds typed router search params to hand 1..N Minds to /chats/assistant. */
export function buildAssistantTeamSearch(
  members: readonly Pick<TeamTrayMember, "mindId">[],
): { mindId?: string; mindIds?: string } {
  const ids = [...new Set(members.map((m) => m.mindId.trim()).filter(Boolean))].slice(
    0,
    MAX_TEAM_TRAY_MINDS,
  );
  if (ids.length === 0) return {};
  const first = ids[0];
  if (ids.length === 1 && first) return { mindId: first };
  return { mindIds: ids.join(",") };
}
