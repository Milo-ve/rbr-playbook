import {
  etiqueta,
  parseIdentidad,
  type Identidad,
} from "../scripts/lib/identidad";
import { EVENT_ID } from "../scripts/lib/mcp-package";
import type { Principal } from "../scripts/lib/mcp-tools";
import { leerAlta, unir, type Alta, type Eventos } from "../scripts/lib/almacen";

/**
 * Who may use the connector and which events each person sees. There are two sources and the
 * grant is their union:
 *  - RBR_ACCESS, a Worker secret edited by hand (never in git, it names people):
 *      {"usuarios": {"github:ana": ["2026-11-28-SLP"], "google:luis@x.com": "*", "milo": ["2026-11-28-SLP"]}}
 *    A key without a prefix is a GitHub login, as before the Google sign-in existed.
 *  - KV, written when someone signs up with an invitation code or by `npm run mcp:acceso`.
 * An empty list gives the method only. Someone in neither source gets nothing, not even the
 * method. A secret that does not parse denies everyone it would have granted.
 */
export type AccessList = Map<Identidad, Eventos>;

export function parseAccess(raw: string | undefined): AccessList {
  const out: AccessList = new Map();
  if (!raw) return out;
  const data: unknown = JSON.parse(raw);
  const users = (data as { usuarios?: unknown } | null)?.usuarios;
  if (typeof users !== "object" || users === null || Array.isArray(users))
    throw new Error('RBR_ACCESS debe ser {"usuarios": {...}}');
  for (const [key, value] of Object.entries(users)) {
    let id: Identidad;
    try {
      id = parseIdentidad(key);
    } catch (e) {
      // The key is not echoed: it may be an e-mail.
      throw new Error(
        `RBR_ACCESS: identidad inválida (${(e as Error).message})`,
      );
    }
    const eventos: Eventos | undefined =
      value === "*"
        ? "*"
        : Array.isArray(value) &&
            value.every((e) => typeof e === "string" && EVENT_ID.test(e))
          ? (value as string[])
          : undefined;
    if (!eventos) throw new Error("RBR_ACCESS: eventos inválidos");
    out.set(id, eventos);
  }
  return out;
}

/** The person's grants from the secret and from KV, or null when neither names them. */
export function principalFor(
  raw: string | undefined,
  id: Identidad,
  alta: Alta | null = null,
): Principal | null {
  let fromSecret: Eventos | undefined;
  try {
    fromSecret = parseAccess(raw).get(id);
  } catch (e) {
    console.error((e as Error).message);
  }
  if (fromSecret === undefined && !alta) return null;
  const eventos = unir(fromSecret ?? [], alta?.eventos ?? []);
  return { id: etiqueta(id), eventos };
}

/** Looked up on every call: KV is read each time, so removing someone shows up straight away. */
export async function resolveAccess(
  env: { RBR_ACCESS?: string; OAUTH_KV: KVNamespace },
  id: Identidad,
): Promise<Principal | null> {
  return principalFor(env.RBR_ACCESS, id, await leerAlta(env.OAUTH_KV, id));
}
