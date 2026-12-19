import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import { readFileSync } from "node:fs";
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

// Lovable needs a server entry in dist/; independent hosts select their own preset.
const preset = process.env["NITRO_PRESET"] || "cloudflare-module";
// Only Pages and Vercel own their layout and backend; any other preset name is Lovable's build.
const independent = /^(cloudflare[-_]pages|vercel)/.test(preset);
if (independent) {
  // Kept out of .env.production so Lovable builds never read another backend's public values.
  const file = new URL("./hosting/independent.env", import.meta.url);
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const pair = /^(VITE_[A-Z_]+)=(.+)$/.exec(line);
    if (pair?.[1] && pair[2]) process.env[pair[1]] ??= pair[2];
  }
}
const sha = process.env["CF_PAGES_COMMIT_SHA"] ?? "";

export default defineConfig(({ command }) => ({
  define: {
    __PAGES_SHA__: JSON.stringify(/^[a-f0-9]{40}$/i.test(sha) ? sha : ""),
  },
  resolve: {
    dedupe: ["react", "react-dom", "@tanstack/react-query", "@tanstack/query-core"],
  },
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      server: { entry: "server" },
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
    }),
    command === "build" &&
      nitro({
        preset,
        ...(independent
          ? {}
          : { output: { dir: "dist", serverDir: "dist/server", publicDir: "dist/client" } }),
        // Nitro guards createRequire(import.meta.url) by name on workerd.
        minify: false,
        cloudflare: {
          nodeCompat: true,
          // Keep root wrangler.toml authoritative for Pages Git builds.
          deployConfig: false,
          pages: { routes: { exclude: ["/assets/*"] } },
        },
      }),
    react(),
    mcp,
  ],
}));
