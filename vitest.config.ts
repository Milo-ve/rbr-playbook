import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Inlined so the alias below reaches the library's own imports.
  test: { server: { deps: { inline: ["@cloudflare/workers-oauth-provider"] } } },
  resolve: {
    // The OAuth library imports this Workers-only module; tests never run its Worker classes.
    alias: { "cloudflare:workers": fileURLToPath(new URL("./worker/__tests__/cloudflare-workers.stub.ts", import.meta.url)) },
  },
});
