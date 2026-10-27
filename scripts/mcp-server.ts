import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { resolve } from "node:path";
import { loadPackage } from "./lib/mcp-package";
import { createRbrServer } from "./lib/mcp-server";
import { projectRoot } from "./lib/root";

/**
 * Local entry (stdio) to try the connector from Claude Code or Codex on this machine.
 * Access comes from the environment, not from the conversation:
 *   RBR_MCP_EVENTOS  event ids separated by commas, or "*". Unset = method only.
 *   RBR_MCP_USUARIO  name shown in rbr_iniciar.
 *   RBR_MCP_PAQUETE  package folder (default dist/mcp-content).
 * The remote server (HTTPS + OAuth) reuses createRbrServer with a Principal from the token.
 */
const root = projectRoot(import.meta.url);

try {
  const pkg = loadPackage(
    resolve(root, process.env.RBR_MCP_PAQUETE ?? "dist/mcp-content"),
  );
  const raw = (process.env.RBR_MCP_EVENTOS ?? "").trim();
  const eventos =
    raw === "*"
      ? "*"
      : raw
          .split(",")
          .map((e) => e.trim())
          .filter(Boolean);
  const server = createRbrServer(pkg, {
    id: process.env.RBR_MCP_USUARIO ?? "local",
    eventos,
  });
  await server.connect(new StdioServerTransport());
  // stderr only: stdout belongs to the protocol, and queries are not logged.
  console.error(`RBR MCP listo · paquete ${pkg.manifest.version}`);
} catch (e) {
  console.error(`Error: ${(e as Error).message}`);
  process.exit(1);
}
