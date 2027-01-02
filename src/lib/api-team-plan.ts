import { freeExecutionAllowed, isBackgroundFreeRole, providerFor } from "./api-provider-catalog";
import { ROLE_PROVIDERS, type AiRole } from "./ai-roles";
export type TeamKey = {
  id: string;
  provider: string;
  model?: string | null;
  costKind?: string | null;
  enabled: boolean;
  status?: string;
};
export type TeamPlan = { role: AiRole; keyIds: string[] }[];
export function roleEligible(role: AiRole, key: TeamKey) {
  return (
    key.enabled &&
    ROLE_PROVIDERS[role].includes(key.provider) &&
    !providerFor(key.provider)?.retired &&
    (!isBackgroundFreeRole(role) || freeExecutionAllowed(key.provider, key.costKind, key.model))
  );
}
/** Keep one free Gemini key available for capture. Prefer separate text providers for live roles.
 * Never auto-assign a paid key; leave a role alone if there is no separate eligible key. */
export function buildFreeTeamPlan(keys: TeamKey[]): TeamPlan {
  const free = keys.filter(
    (k) =>
      k.status !== "invalid" && freeExecutionAllowed(k.provider, k.costKind, k.model) && k.enabled,
  );
  const video = free.filter((k) => roleEligible("mine", k));
  const heldVideo = video[0]?.id;
  const used = new Set<string>();
  const plan: TeamPlan = [];
  for (const role of ["chat", "assistant", "translate"] as const) {
    const candidates = free.filter(
      (k) => roleEligible(role, k) && k.id !== heldVideo && !used.has(k.id),
    );
    const chosen = candidates.find((k) => k.provider !== "gemini") ?? candidates[0];
    if (chosen) {
      used.add(chosen.id);
      plan.push({ role, keyIds: [chosen.id] });
    }
  }
  for (const role of ["mine", "mine_write", "core_brain"] as const) {
    const rest = free.filter((k) => roleEligible(role, k) && !used.has(k.id));
    const ordered =
      role === "mine"
        ? rest
        : [
            ...rest.filter((k) => k.provider !== "gemini"),
            ...rest.filter((k) => k.provider === "gemini"),
          ];
    if (ordered.length) plan.push({ role, keyIds: ordered.map((k) => k.id) });
  }
  return plan;
}
