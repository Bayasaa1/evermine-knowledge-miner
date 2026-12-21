import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { targetUrl } from "./src/supabase-project";

const branch = process.env["CF_PAGES_BRANCH"];
if (branch && branch !== "cloudflare-live")
  throw new Error("Pages must build cloudflare-live only");
const preset = process.env["NITRO_PRESET"] || "cloudflare-pages";
if (preset !== "cloudflare-pages") throw new Error("Only the Cloudflare Pages preset is supported");
const env = loadEnv("production", process.cwd(), "VITE_SUPABASE_");
targetUrl(env["VITE_SUPABASE_URL"]);
const key = env["VITE_SUPABASE_PUBLISHABLE_KEY"];
if (!key?.startsWith("sb_publishable_")) throw new Error("Expected public Supabase configuration");
const sha = process.env["CF_PAGES_COMMIT_SHA"] ?? "";

export default defineConfig(({ command }) => ({
  define: {
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(targetUrl()),
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(key),
    __PAGES_SHA__: JSON.stringify(/^[a-f0-9]{40}$/i.test(sha) ? sha : ""),
  },
  // Merge the initial shared graph only. Keep editor, chat and modal imports lazy.
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: [{ name: "startup", tags: ["$initial"], minShareCount: 2 }],
            },
          },
        },
      },
    },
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
  ],
}));
