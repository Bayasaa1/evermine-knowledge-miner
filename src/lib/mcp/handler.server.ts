import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { requestClient } from "@/integrations/supabase/request.server";
export async function handleMcp(request: Request, tools: typeof import("./index").default) {
  const server = new Server(
    { name: "evermind", version: "1.0.0" },
    { capabilities: { tools: {} } },
  );
  const client = requestClient(request.headers.get("authorization")!.slice(7));
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map(({ schema, name, title, description, annotations }) => ({
      name,
      title,
      description,
      annotations,
      inputSchema: z.toJSONSchema(schema, { io: "input" }) as Tool["inputSchema"],
    })),
  }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const tool = tools.find((t) => t.name === params.name);
    if (!tool) throw new Error("Unknown tool");
    return tool.run(params.arguments ?? {}, client);
  });
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}
