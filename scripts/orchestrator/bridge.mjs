import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { run, workers } from "./worker.mjs";
const name = process.argv[2];
if (!Object.hasOwn(workers, name)) process.exit(1);
const server = new McpServer({ name, version: "1.0.0" });
server.registerTool(
  "consult_" + name,
  {
    description:
      "Advisory consultation. Sends task and source inventory to a paid worker. Confirm scope first.",
    inputSchema: { task: z.string().min(1).max(4000), dry: z.boolean().default(true) },
  },
  async (args) => {
    try {
      return { content: [{ type: "text", text: await run(name, args) }] };
    } catch {
      return {
        isError: true,
        content: [{ type: "text", text: "Consultation unavailable. Check agents:status." }],
      };
    }
  },
);
await server.connect(new StdioServerTransport());
