import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { LoadedPackage } from "../scripts/lib/mcp-package";
import { createRbrServer } from "../scripts/lib/mcp-server";
import { identidadGithub, parseIdentidad, type Identidad } from "../scripts/lib/identidad";
import { resolveAccess } from "./access";

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });

/** What the token carries. `login` is the shape of tokens issued before Google sign-in existed. */
export interface Props {
  identidad?: unknown;
  login?: unknown;
}

function identidadDe(props: Props | undefined): Identidad | null {
  try {
    if (typeof props?.identidad === "string") return parseIdentidad(props.identidad);
    if (typeof props?.login === "string") return identidadGithub(props.login);
  } catch {
    // A token whose identity does not parse is treated as having none.
  }
  return null;
}

/**
 * The MCP endpoint behind the OAuth gate. The identity comes from the verified token; what that
 * identity may see is read from the secret and from KV on every request, so removing a person
 * takes effect at once, without waiting for their token to expire.
 */
export async function handleMcp(
  request: Request,
  env: { RBR_ACCESS?: string; OAUTH_KV: KVNamespace },
  props: Props | undefined,
  pkg: LoadedPackage,
): Promise<Response> {
  const identidad = identidadDe(props);
  const principal = identidad ? await resolveAccess(env, identidad) : null;
  if (!principal) return json(403, { error: "forbidden", error_description: "Sin acceso a RBR" });

  // Stateless: nothing is kept between calls, so any Worker instance can answer.
  if (request.method !== "POST")
    return json(405, { error: "method_not_allowed" }, { Allow: "POST" });

  const server = createRbrServer(pkg, principal);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(request);
}
