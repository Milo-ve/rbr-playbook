import { execFileSync } from "node:child_process";
import {
  PREFIJO_ALTA,
  eventosValidos,
  guardarAlta,
  leerAlta,
  quitarAlta,
  type Alta,
  type Eventos,
  type Kv,
} from "./almacen";
import { generarCodigo, hex, normalizar, sha256 } from "./codigos";
import { parseIdentidad, type Identidad } from "./identidad";
import { EVENT_ID } from "./mcp-package";

/** What each command needs from the outside, so the logic can be tested without Cloudflare. */
export interface AccesoDeps {
  kv: Kv & { list(prefix: string): Promise<string[]> };
  ahora: () => Date;
}

export interface Fila {
  identidad: string;
  eventos: Eventos;
  desde: string;
  via: Alta["via"];
}

/** Everyone signed up in KV (people granted only in the RBR_ACCESS secret are not listed here). */
export async function listar(kv: AccesoDeps["kv"]): Promise<Fila[]> {
  const out: Fila[] = [];
  for (const key of await kv.list(PREFIJO_ALTA)) {
    const identidad = key.slice(PREFIJO_ALTA.length) as Identidad;
    const alta = await leerAlta(kv, identidad);
    if (alta) out.push({ identidad, ...alta });
  }
  return out.sort((a, b) => a.identidad.localeCompare(b.identidad));
}

export function parseEventos(texto: string): Eventos {
  const eventos: Eventos =
    texto === "*" ? "*" : texto.split(",").map((e) => e.trim());
  if (!eventosValidos(eventos) || (eventos !== "*" && eventos.length === 0))
    throw new Error(
      'El evento debe verse como 2026-11-28-SLP (o "*" para todos).',
    );
  return eventos;
}

export async function agregar(
  deps: AccesoDeps,
  identidad: string,
  eventos: string,
): Promise<Identidad> {
  const id = parseIdentidad(identidad);
  await guardarAlta(deps.kv, id, parseEventos(eventos), "manual", deps.ahora());
  return id;
}

/** True when there was a sign-up to remove. Either way the person is blocked from the invitation code. */
export async function quitar(
  deps: AccesoDeps,
  identidad: string,
): Promise<boolean> {
  const id = parseIdentidad(identidad);
  const habia = (await leerAlta(deps.kv, id)) !== null;
  await quitarAlta(deps.kv, id, deps.ahora());
  return habia;
}

/**
 * A new code and the RBR_CODIGOS entry to paste into the secret. The secret holds only the hash,
 * so the code is shown once, here, and nowhere else.
 */
export async function codigoNuevo(evento: string, ahora: Date) {
  if (!EVENT_ID.test(evento))
    throw new Error("El evento debe verse como 2026-11-28-SLP.");
  const codigo = generarCodigo();
  const entrada = {
    codigo: `sha256:${hex(await sha256(normalizar(codigo)))}`,
    emitido: ahora.toISOString().slice(0, 10),
  };
  return { codigo, evento, secreto: JSON.stringify({ [evento]: entrada }) };
}

// ---- wrangler -----------------------------------------------------------------------------------

export interface WranglerOpts {
  config: string;
  binding: string;
  local: boolean;
  persistTo?: string;
}

type Run = (args: string[]) => string;
const runWrangler: Run = (args) =>
  execFileSync("npx", ["wrangler", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

/** `wrangler kv key` as a Kv. Remote unless told otherwise: that is where the people are. */
export function wranglerKv(
  o: WranglerOpts,
  run: Run = runWrangler,
): AccesoDeps["kv"] {
  const where = (): string[] => [
    "--binding",
    o.binding,
    "--config",
    o.config,
    ...(o.local
      ? ["--local", ...(o.persistTo ? ["--persist-to", o.persistTo] : [])]
      : ["--remote"]),
  ];
  return {
    async list(prefix) {
      const out = run(["kv", "key", "list", "--prefix", prefix, ...where()]);
      const json = out.slice(out.indexOf("["));
      return (JSON.parse(json) as { name: string }[]).map((k) => k.name);
    },
    async get(key) {
      const out = run(["kv", "key", "get", key, ...where()]);
      return /Value not found/.test(out) ? null : out;
    },
    async put(key, value) {
      run(["kv", "key", "put", key, value, ...where()]);
    },
    async delete(key) {
      run(["kv", "key", "delete", key, ...where()]);
    },
  };
}
