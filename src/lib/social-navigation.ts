import type { SocialPage } from "@/lib/social-page";
import type { SearchSchemaInput } from "@tanstack/react-router";

export type SocialTab = "personas" | "projects" | "videos" | "saved";

export function socialTabSearch(search: Record<string, unknown> & SearchSchemaInput): { tab: SocialTab } {
  return { tab: search["tab"] === "personas" || search["tab"] === "videos" || search["tab"] === "saved" ? search["tab"] : "projects" };
}

export function accountTabSearch(search: Record<string, unknown> & SearchSchemaInput): { tab: SocialTab } {
  return socialTabSearch({ ...search, tab: search["tab"] ?? "personas" });
}

export function hasInAppBack(historyLength: number, index: unknown): boolean {
  // Browser length includes external sites; only the router index proves an app entry exists.
  return historyLength > 1 && typeof index === "number" && Number.isFinite(index) && index > 0;
}

export function socialParent(page: Pick<SocialPage, "kind" | "account" | "project">) {
  if (page.kind === "project" && page.project?.personaId) {
    return { to: "/persona/$id", params: { id: page.project.personaId } } as const;
  }
  if (page.kind !== "account" && page.account.username) {
    return { to: "/u/$handle", params: { handle: page.account.username } } as const;
  }
  return { to: "/" } as const;
}