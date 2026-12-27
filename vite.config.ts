// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { createHash } from "node:crypto";
import path from "node:path";
import type { Plugin } from "vite";

import { apiContractPlugin } from "./scripts/api-contract";

const mode = process.env["NODE_ENV"] === "production" ? "production" : "development";

const createBuildId = () => {
  const explicit =
    process.env["VITE_APP_BUILD_ID"] || process.env["COMMIT_SHA"] || process.env["VERCEL_GIT_COMMIT_SHA"];
  if (explicit) return explicit.slice(0, 40);
  return `${mode}-${Date.now()}-${createHash("sha1").update(`${mode}-${Date.now()}`).digest("hex").slice(0, 10)}`;
};

const buildId = createBuildId();

// Serves /version.json so the in-app update manager can detect a new build.
const appVersionPlugin = (): Plugin => ({
  name: "amehnities-app-version",
  configureServer(server) {
    server.middlewares.use("/version.json", (_req, res) => {
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
      res.end(JSON.stringify({ buildId, generatedAt: new Date().toISOString() }));
    });
  },
  generateBundle() {
    // Only the browser bundle is served as static files.
    if (this.environment && this.environment.name !== "client") return;
    this.emitFile({
      type: "asset",
      fileName: "version.json",
      source: JSON.stringify({ buildId, generatedAt: new Date().toISOString() }),
    });
  },
});

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
    },
    // Every worker in this app is started with `new Worker(url, { type: "module" })`,
    // so worker chunks must be emitted as ES modules (the default "iife" format cannot
    // emit the code-split chunk a worker creates when it lazily imports a module).
    worker: {
      format: "es",
    },
    plugins: [appVersionPlugin(), apiContractPlugin()],
    resolve: {
      alias: [
        // The generated client file is pinned to a retired backend address.
        // Route every import to a client built from the live backend env vars.
        {
          find: /^@\/integrations\/supabase\/client$/,
          replacement: path.resolve(import.meta.dirname, "./src/integrations/backendClient.ts"),
        },
        // This unzip helper (used by shapefile import) only publishes node and browser builds,
        // which the server bundle cannot resolve; it only ever runs in the browser.
        {
          find: /^but-unzip$/,
          replacement: path.resolve(import.meta.dirname, "./node_modules/but-unzip/index.browser.min.mjs"),
        },
      ],
    },
  },
});
