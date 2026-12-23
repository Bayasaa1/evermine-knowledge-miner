import { handleCouncilClaude } from "./handler.ts";

Deno.serve((req) => handleCouncilClaude(req, (name) => Deno.env.get(name)));
