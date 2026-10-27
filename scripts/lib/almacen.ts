import type { AuthRequest } from "@cloudflare/workers-oauth-provider";
import { hex, iguales, sha256 } from "./codigos";
import type { Identidad } from "./identidad";
import { EVENT_ID } from "./mcp-package";

/**
 * Everything the self-service sign-up keeps in OAUTH_KV, under the `rbr:` prefix so it never
 * mixes with the library's own keys. Keys hold hashes of identities where nothing needs to list
 * them; the sign-ups themselves are keyed by identity so `npm run mcp:acceso` can list them.
 */
/** The slice of a Workers KV namespace this code uses; `wrangler kv` implements it for the admin script. */
export interface Kv {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export const PREFIJO_ALTA = "rbr:alta:";
export const PREFIJO_BAJA = "rbr:baja:";
const PREFIJO_PENDIENTE = "rbr:pend:";
const PREFIJO_INTENTOS = "rbr:int:";

export const PENDIENTE_TTL = 600;
export const LIMITES = { identidad: 5, ip: 15, ventana: 1800 } as const;

export type Eventos = string[] | "*";

export interface Alta {
  eventos: Eventos;
  /** ISO date-time of the sign-up. */
  desde: string;
  via: "codigo" | "manual";
}

export const claveAlta = (id: Identidad) => `${PREFIJO_ALTA}${id}`;
export const claveBaja = (id: Identidad) => `${PREFIJO_BAJA}${id}`;

export const eventosValidos = (v: unknown): v is Eventos =>
  v === "*" ||
  (Array.isArray(v) &&
    v.every((e) => typeof e === "string" && EVENT_ID.test(e)));

export function unir(a: Eventos, b: Eventos): Eventos {
  if (a === "*" || b === "*") return "*";
  return [...new Set([...a, ...b])];
}

/** A record that does not parse gives nothing: it is ignored, never half-trusted. */
export function parseAlta(text: string | null): Alta | null {
  if (!text) return null;
  try {
    const a = JSON.parse(text) as Partial<Alta> | null;
    if (!a || !eventosValidos(a.eventos) || typeof a.desde !== "string")
      return null;
    return {
      eventos: a.eventos,
      desde: a.desde,
      via: a.via === "manual" ? "manual" : "codigo",
    };
  } catch {
    return null;
  }
}

export async function leerAlta(
  kv: Kv,
  id: Identidad,
): Promise<Alta | null> {
  return parseAlta(await kv.get(claveAlta(id)));
}

/** Adds events to whatever the person already has in KV. */
export async function guardarAlta(
  kv: Kv,
  id: Identidad,
  eventos: Eventos,
  via: Alta["via"],
  ahora: Date,
): Promise<Alta> {
  const previa = await leerAlta(kv, id);
  const alta: Alta = {
    eventos: previa ? unir(previa.eventos, eventos) : eventos,
    desde: previa?.desde ?? ahora.toISOString(),
    via: previa?.via ?? via,
  };
  await kv.put(claveAlta(id), JSON.stringify(alta));
  // Whoever gets access again is no longer blocked from the code.
  await kv.delete(claveBaja(id));
  return alta;
}

/** Removing someone also stops the invitation code from letting them straight back in. */
export async function quitarAlta(
  kv: Kv,
  id: Identidad,
  ahora: Date,
): Promise<void> {
  await kv.delete(claveAlta(id));
  await kv.put(claveBaja(id), JSON.stringify({ desde: ahora.toISOString() }));
}

export async function estaDeBaja(
  kv: Kv,
  id: Identidad,
): Promise<boolean> {
  return (await kv.get(claveBaja(id))) !== null;
}

// ---- Pending steps: the OAuth request waits in KV, tied to the browser that started it -------

export interface Pendiente {
  /** `eleccion`: which provider; `codigo`: the invitation code. */
  paso: "eleccion" | "codigo";
  request: AuthRequest;
  identidad?: Identidad;
  /** The provider's stable account id, used as the grant's user id. */
  userId?: string;
}

const random = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
};
const cookieName = (handle: string) => `__Host-rbr-pend-${handle.slice(0, 8)}`;
const claveDe = async (handle: string) =>
  `${PREFIJO_PENDIENTE}${hex(await sha256(handle))}`;

function leerCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

/**
 * Saves a step for ten minutes and returns the handle for the form. The binding cookie is added
 * to `headers`; only the browser that holds it can resume the step.
 */
export async function crearPendiente(
  kv: Kv,
  p: Pendiente,
  headers: Headers,
): Promise<string> {
  const handle = random();
  const binding = random();
  await kv.put(
    await claveDe(handle),
    JSON.stringify({ binding: hex(await sha256(binding)), pendiente: p }),
    { expirationTtl: PENDIENTE_TTL },
  );
  headers.append(
    "Set-Cookie",
    `${cookieName(handle)}=${binding}; Max-Age=${PENDIENTE_TTL}; Path=/; Secure; HttpOnly; SameSite=Lax`,
  );
  return handle;
}

/**
 * Takes the step back, once: it is deleted as it is read, so a handle that is replayed, expired
 * or opened in another browser gives null. A wrong browser does not burn the step.
 */
export async function consumirPendiente(
  kv: Kv,
  request: Request,
  handle: string,
  paso: Pendiente["paso"],
  headers: Headers,
): Promise<Pendiente | null> {
  if (!handle || handle.length < 16) return null;
  const key = await claveDe(handle);
  const text = await kv.get(key);
  const binding = leerCookie(request, cookieName(handle));
  if (!text || !binding) return null;
  let rec: { binding?: string; pendiente?: Pendiente };
  try {
    rec = JSON.parse(text);
  } catch {
    return null;
  }
  const esperado = rec.binding ?? "";
  if (
    !iguales(
      new TextEncoder().encode(hex(await sha256(binding))),
      new TextEncoder().encode(esperado),
    )
  )
    return null;
  await kv.delete(key);
  headers.append(
    "Set-Cookie",
    `${cookieName(handle)}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax`,
  );
  return rec.pendiente?.paso === paso ? rec.pendiente : null;
}

// ---- Attempt limits --------------------------------------------------------------------------

const claveIntentos = async (tipo: "i" | "ip", valor: string) =>
  `${PREFIJO_INTENTOS}${tipo}:${hex(await sha256(valor))}`;

async function contar(kv: Kv, key: string): Promise<number> {
  return Number.parseInt((await kv.get(key)) ?? "0", 10) || 0;
}

/** True when this identity or this address has used up its tries. */
export async function intentosAgotados(
  kv: Kv,
  id: Identidad,
  ip: string,
): Promise<boolean> {
  const [porId, porIp] = await Promise.all([
    contar(kv, await claveIntentos("i", id)),
    contar(kv, await claveIntentos("ip", ip)),
  ]);
  return porId >= LIMITES.identidad || porIp >= LIMITES.ip;
}

/**
 * Counts one wrong code against the identity and the address. KV cannot increment atomically,
 * so two simultaneous guesses may count once; the limit is a brake, not an exact meter.
 */
export async function registrarFallo(
  kv: Kv,
  id: Identidad,
  ip: string,
): Promise<void> {
  for (const key of [
    await claveIntentos("i", id),
    await claveIntentos("ip", ip),
  ])
    await kv.put(key, String((await contar(kv, key)) + 1), {
      expirationTtl: LIMITES.ventana,
    });
}
