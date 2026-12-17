export type ProfileTab = "minds" | "personas" | "saved";

export function profileSearch(search: Record<string, unknown>): { tab?: ProfileTab; create?: "persona" } {
  if (search["create"] === "persona") return { tab: "personas", create: "persona" };
  const tab = search["tab"];
  return tab === "saved" || tab === "personas" || tab === "minds" ? { tab } : {};
}
