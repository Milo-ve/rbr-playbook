import { EVENT_ID } from "./mcp-package";

/**
 * Invitation codes, one per event, kept in the Worker secret RBR_CODIGOS:
 *   {"2026-11-28-SLP": {"codigo": "sha256:<hex>", "emitido": "2026-10-26"}}
 * `codigo` is either the code itself or `sha256:` plus the hex digest of the normalized code.
 * A code stops working VIGENCIA_DIAS days after `emitido`; rotating it is putting a new entry.
 */
export const VIGENCIA_DIAS = 60;
const DIA_MS = 86_400_000;

export interface CodigoEvento {
  evento: string;
  /** SHA-256 of the normalized code. */
  digest: Uint8Array;
  /** Instant (ms) from which the code no longer works. */
  vence: number;
}

/** Case, spaces and dashes do not matter when someone types a code from a chat message. */
export const normalizar = (codigo: string) =>
  codigo.replace(/[\s-]/g, "").toUpperCase();

export async function sha256(texto: string): Promise<Uint8Array> {
  return new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)),
  );
}

export const hex = (bytes: Uint8Array) =>
  [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

const fromHex = (s: string) =>
  new Uint8Array(s.match(/../g)!.map((h) => parseInt(h, 16)));

/** Compares two digests in time that does not depend on where they differ. */
export function iguales(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/**
 * Reads the secret. An entry that is wrong (no date, bad hash) is skipped and named in the log,
 * so a typo closes that one event instead of opening it. Nothing here logs a code.
 */
export async function parseCodigos(
  raw: string | undefined,
): Promise<CodigoEvento[]> {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    console.error("RBR_CODIGOS no es JSON");
    return [];
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    console.error("RBR_CODIGOS debe ser un objeto por evento");
    return [];
  }
  const out: CodigoEvento[] = [];
  for (const [evento, entry] of Object.entries(data)) {
    const e = entry as { codigo?: unknown; emitido?: unknown } | null;
    const emitido =
      typeof e?.emitido === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.emitido)
        ? Date.parse(`${e.emitido}T00:00:00Z`)
        : NaN;
    if (
      !EVENT_ID.test(evento) ||
      typeof e?.codigo !== "string" ||
      !e.codigo ||
      Number.isNaN(emitido)
    ) {
      console.error(
        `RBR_CODIGOS: entrada inválida para ${EVENT_ID.test(evento) ? evento : "(evento mal escrito)"}; hace falta "codigo" y "emitido" (AAAA-MM-DD)`,
      );
      continue;
    }
    const hashed = /^sha256:([0-9a-f]{64})$/.exec(e.codigo);
    out.push({
      evento,
      digest: hashed ? fromHex(hashed[1]!) : await sha256(normalizar(e.codigo)),
      vence: emitido + VIGENCIA_DIAS * DIA_MS,
    });
  }
  return out;
}

/**
 * The events this code opens, or an empty list. Every entry is compared, with no early exit, so
 * the answer does not tell how close a guess was or which event it belongs to.
 */
export async function eventosPorCodigo(
  raw: string | undefined,
  ingresado: string,
  ahora: Date,
): Promise<string[]> {
  const digest = await sha256(normalizar(ingresado));
  const eventos: string[] = [];
  for (const c of await parseCodigos(raw)) {
    const coincide = iguales(digest, c.digest);
    const vigente = ahora.getTime() < c.vence;
    if (coincide && vigente) eventos.push(c.evento);
  }
  return eventos;
}

const ALFABETO = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

/** A new random code like `K7M2-9QXP-4TBH` (12 characters, about 58 bits). */
export function generarCodigo(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const chars = [...bytes].map((b) => ALFABETO[b % ALFABETO.length]!);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8)]
    .map((g) => g.join(""))
    .join("-");
}
