// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import { normalize } from "node:path";

const mcp = mcpPlugin();
// MCP 3.6 compares Vite's slash-separated root with native resolved paths.
// Give only this plugin a Windows-native root, preserving route generation.
const resolveMcpConfig = mcp.configResolved;
if (process.platform === "win32" && typeof resolveMcpConfig === "function") {
  mcp.configResolved = function (config) {
    return resolveMcpConfig.call(this, { ...config, root: normalize(config.root) });
  };
}

const independent = ["cloudflare-pages", "vercel"].includes(process.env["NITRO_PRESET"] ?? "");

export default defineConfig({
  // Plain Vite builds should emit the same entry and assets as Lovable Publish.
  ...(!independent && {
    nitro: { output: { dir: "dist", serverDir: "dist/server", publicDir: "dist/client" } },
  }),
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    define: {
      __INDEPENDENT_HOST__: JSON.stringify(independent),
    },
    plugins: [mcp],
  },
});
