import OAuthProvider, { AuthorizationError, CimdFetchError } from "@cloudflare/workers-oauth-provider";
import { escapeHtml, messagePage } from "./consent";
import type { Env } from "./env";
import { html, manejarLogin, SCOPE } from "./login";
import { handleMcp, type Props } from "./mcp";
import embedded from "./paquete.generated.json";
import { getPackage, type EmbeddedPackage } from "./paquete";

export type { Env } from "./env";

/** Errors the person can act on are shown here; anything else is a bug or an outage. */
function authError(error: unknown): Response | null {
  if (error instanceof AuthorizationError && error.redirectTo)
    return Response.redirect(error.redirectTo, 302);
  if (error instanceof AuthorizationError)
    return html(messagePage("No se pudo conectar", error.description), 400);
  if (error instanceof CimdFetchError)
    return html(messagePage("No se pudo conectar", "No se pudo verificar la aplicación."), 400);
  return null;
}

const defaultHandler: ExportedHandler<Env> = {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      const login = await manejarLogin(request, env);
      if (login) return login;
      if (url.pathname === "/")
        return html(
          `<!doctype html><meta charset="utf-8"><title>RBR</title><p>Conector MCP de RBR. Agrega <code>${escapeHtml(url.origin)}/mcp</code> como conector remoto.</p>`,
        );
      return new Response("No encontrado", { status: 404 });
    } catch (error) {
      const shown = authError(error);
      if (shown) return shown;
      console.error("authorize", error instanceof Error ? error.message : "error");
      return html(messagePage("Error", "No se pudo completar el inicio de sesión. Intenta de nuevo."), 500);
    }
  },
};

const mcpHandler: ExportedHandler<Env> = {
  fetch: (request, env, ctx) =>
    handleMcp(request, env, (ctx as unknown as { props?: Props }).props, getPackage(embedded as EmbeddedPackage)),
};

let provider: OAuthProvider<Env> | undefined;

// Built on the first request because the public URL comes from the environment.
export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    provider ??= new OAuthProvider<Env>({
      apiRoute: "/mcp",
      apiHandler: mcpHandler as never,
      defaultHandler,
      authorizeEndpoint: "/authorize",
      tokenEndpoint: "/token",
      clientRegistrationEndpoint: "/register",
      clientIdMetadataDocumentEnabled: true,
      scopesSupported: [SCOPE],
      requiredScopes: [SCOPE],
      resourceMetadata: {
        resource: `${env.PUBLIC_URL}/mcp`,
        authorization_servers: [env.PUBLIC_URL],
        resource_name: "RBR Playbook",
      },
    });
    return provider.fetch(request, env, ctx);
  },
};
