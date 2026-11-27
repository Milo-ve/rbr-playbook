import { CUPO, nuevoId } from "./aporte";
import { bytesUsados } from "./almacen";
import type { Env } from "./env";

/**
 * How much of the storage budget is used. Counting means listing the whole bucket, so the result is
 * kept in memory for a short while per Worker instance (no KV writes: the free plan allows few).
 * Uploads additionally reserve space with conditional R2 writes, shared across Worker instances.
 */
const VIGENCIA_MS = 30_000;
const memoria = new WeakMap<R2Bucket, { bytes: number; hasta: number }>();

export interface EstadoCupo {
  usados: number;
  aviso: number;
  tope: number;
  /** "ok" below the warning, "aviso" from 2 GB, "lleno" from 5 GB. */
  nivel: "ok" | "aviso" | "lleno";
}

const numero = (v: string | undefined, porDefecto: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : porDefecto;
};

export function limitesCupo(env: Env) {
  return {
    aviso: numero(env.CUPO_AVISO_BYTES, CUPO.aviso),
    tope: numero(env.CUPO_TOPE_BYTES, CUPO.tope),
  };
}

export async function usados(env: Env, fresco = false): Promise<number> {
  const guardado = memoria.get(env.MURO_R2);
  if (!fresco && guardado && guardado.hasta > Date.now()) return guardado.bytes;
  const bytes = await bytesUsados(env.MURO_R2);
  memoria.set(env.MURO_R2, { bytes, hasta: Date.now() + VIGENCIA_MS });
  return bytes;
}

/** After a delete: the next check lists again. */
export function olvidar(env: Env): void {
  memoria.delete(env.MURO_R2);
}

export async function estadoCupo(
  env: Env,
  fresco = false,
): Promise<EstadoCupo> {
  const { aviso, tope } = limitesCupo(env);
  const bytes = await usados(env, fresco);
  return {
    usados: bytes,
    aviso,
    tope,
    nivel: bytes >= tope ? "lleno" : bytes >= aviso ? "aviso" : "ok",
  };
}

const CLAVE_RESERVAS = "control/cupo.json";
const INTENTOS = 12;
type Reservas = { version: string; pendientes: Record<string, number> };

const esperarReintento = () => new Promise(resolve => setTimeout(resolve, 1100 + Math.random() * 300));

async function escribirControl(r2: R2Bucket, texto: string, onlyIf: R2Conditional) {
  try {
    return await r2.put(CLAVE_RESERVAS, texto, { onlyIf, httpMetadata: { contentType: "application/json" } });
  } catch (error) {
    // R2 limits repeated writes to one key. Back off and re-read rather than reusing a stale ETag.
    if (error instanceof Error && /429|too many|rate.?limit/i.test(error.message)) return null;
    throw error;
  }
}

async function leerReservas(r2: R2Bucket) {
  const obj = await r2.get(CLAVE_RESERVAS);
  const datos: Reservas = obj ? JSON.parse(await obj.text()) : { version: "", pendientes: {} };
  if (!datos.pendientes || typeof datos.pendientes !== "object" ||
      Object.values(datos.pendientes).some(n => !Number.isSafeInteger(n) || n <= 0)) {
    throw new Error("Control de espacio no válido; subidas cerradas por seguridad.");
  }
  return { obj, datos };
}

/**
 * Reserve before writing media. R2 serializes conditional writes to this key. Reading the ledger
 * before listing ensures a completed upload cannot disappear from both the count and reservations.
 * Unique versions prevent an empty ledger from reusing a previous ETag (the ABA problem).
 * A crashed upload keeps its reservation: conservative, never automatically overbooks storage.
 */
export async function reservar(env: Env, bytes: number): Promise<string | null> {
  const id = nuevoId();
  for (let i = 0; i < INTENTOS; i++) {
    if (i) await esperarReintento();
    const { obj, datos } = await leerReservas(env.MURO_R2);
    const pendientes = { ...datos.pendientes, [id]: bytes };
    const texto = JSON.stringify({ version: nuevoId(), pendientes });
    const crecimiento = Math.max(0, new TextEncoder().encode(texto).length - (obj?.size ?? 0));
    const total = await usados(env, true);
    const reservados = Object.values(pendientes).reduce((a, b) => a + b, 0);
    if (total + reservados + crecimiento > limitesCupo(env).tope) return null;
    const escrito = await escribirControl(env.MURO_R2, texto,
      obj ? { etagMatches: obj.etag } : { etagDoesNotMatch: "*" });
    if (escrito) { olvidar(env); return id; }
  }
  throw new Error("Muchas subidas simultáneas. Intenta de nuevo en unos segundos.");
}

/** Only release after R2 confirms the media write; ambiguous failures keep the reservation. */
export async function finalizarReserva(env: Env, id: string): Promise<void> {
  for (let i = 0; i < INTENTOS; i++) {
    if (i) await esperarReintento();
    const { obj, datos } = await leerReservas(env.MURO_R2);
    if (!obj || !(id in datos.pendientes)) return;
    delete datos.pendientes[id];
    datos.version = nuevoId();
    if (await escribirControl(env.MURO_R2, JSON.stringify(datos), { etagMatches: obj.etag })) {
      olvidar(env); return;
    }
  }
  throw new Error("No se pudo liberar la reserva de espacio.");
}

export async function guardarArchivo(env: Env, clave: string, cuerpo: Blob, tipo: string): Promise<boolean> {
  const reserva = await reservar(env, cuerpo.size);
  if (!reserva) return false;
  await env.MURO_R2.put(clave, cuerpo, { httpMetadata: { contentType: tipo } });
  try { await finalizarReserva(env, reserva); }
  catch { console.error("muro: reserva conservada tras guardar archivo"); }
  olvidar(env);
  return true;
}

export const formatoGB = (bytes: number) =>
  `${(bytes / 1024 ** 3).toLocaleString("es-MX", { maximumFractionDigits: 2, minimumFractionDigits: bytes < 1024 ** 3 ? 2 : 1 })} GB`;
