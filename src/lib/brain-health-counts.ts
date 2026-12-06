const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const len = (value: unknown) => Array.isArray(value) ? value.length : 0;

/** Count saved modern, legacy and rebuilt evidence without modifying any layer. */
export function deepBrainCounts(payload: Record<string, unknown>) {
  const result = record(payload["result"]);
  const rebuilt = payload["deepBrainRebuild"];
  const layers = [result["deepBrain"], result["deep"] ?? result,
    ...(Array.isArray(rebuilt) ? rebuilt : [rebuilt])];
  let models = 0, quotes = 0, rules = 0;
  for (const value of layers) {
    const layer = record(value);
    models += len(layer["mentalModels"]) + len(layer["mental_models"]) + len(layer["core_mental_models"]);
    quotes += len(layer["verbatimQuotes"]) + len(layer["verbatim_quotes"]) + len(layer["signature_quotes_and_stories"]);
    rules += len(layer["frameworks"]) + len(layer["decision_rules"]) + len(layer["decision_playbooks"]);
  }
  return { models, quotes, rules };
}