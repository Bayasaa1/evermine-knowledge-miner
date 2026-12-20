import { defineTool } from "../tool";

export default defineTool({
  name: "list_personas",
  title: "List personas",
  description: "List the signed-in creator's Evermind personas (creator identities).",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_input, ctx) => {
    const supabase = ctx;
    const { data, error } = await supabase
      .from("creator_personas")
      .select("id,name,handle,bio,is_active,created_at")
      .order("created_at", { ascending: true });
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { personas: data ?? [] },
    };
  },
});
