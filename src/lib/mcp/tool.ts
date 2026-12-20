import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CallToolResult, ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";

// Preserve each tool's inferred arguments, including defaults, without platform glue.
export function defineTool<T extends z.ZodRawShape>(spec: {
  name: string;
  title: string;
  description: string;
  annotations: ToolAnnotations;
  inputSchema: T;
  handler: (input: z.output<z.ZodObject<T>>, client: SupabaseClient) => Promise<CallToolResult>;
}) {
  const { inputSchema, handler, ...meta } = spec;
  const schema = z.object(inputSchema);
  return {
    ...meta,
    schema,
    run: (args: unknown, client: SupabaseClient) => handler(schema.parse(args), client),
  };
}
