/** Admin session and per-IP limits. Nothing here stores an IP: keys hold a hash of it. */

async function sha256Hex(texto: string): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)),
  );
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time comparison, so a wrong password takes as long as a right one. */
export function iguales(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export const COOKIE = "muro_admin";
const SESION_SEGUNDOS = 7 * 86_400;

/** The cookie holds a hash of the password with a fixed label, never the password itself. */
const valorSesion = (password: string) =>
  sha256Hex(`rbr-muro-sesion:${password}`);

export async function passwordCorrecto(
  password: string,
  secreto: string | undefined,
): Promise<boolean> {
  if (!secreto) return false;
  return iguales(await sha256Hex(password), await sha256Hex(secreto));
}

export async function cookieSesion(secreto: string): Promise<string> {
  return `${COOKIE}=${await valorSesion(secreto)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESION_SEGUNDOS}`;
}

export const cookieSalir = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

function leerCookie(request: Request, nombre: string): string | null {
  for (const parte of (request.headers.get("Cookie") ?? "").split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === nombre) return v.join("=");
  }
  return null;
}

/** True only when the cookie matches the current secret: changing MURO_ADMIN signs everyone out. */
export async function esAdmin(
  request: Request,
  secreto: string | undefined,
): Promise<boolean> {
  if (!secreto) return false;
  const valor = leerCookie(request, COOKIE);
  return valor !== null && iguales(valor, await valorSesion(secreto));
}

export const LIMITES_IP = {
  aporte: { max: 10, ventana: 3600 },
  video: { max: 10, ventana: 3600 },
  /** Up to 4 photos per aporte, so room for several aportes and a few retries. */
  foto: { max: 40, ventana: 3600 },
  login: { max: 5, ventana: 1800 },
} as const;
export type Accion = keyof typeof LIMITES_IP;

/** The slice of Workers KV this file uses, so tests can pass a map. */
export interface KvContador {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
}

const claveLimite = async (accion: Accion, ip: string) =>
  `lim:${accion}:${await sha256Hex(`rbr-muro:${ip}`)}`;

/**
 * Counts one use and says whether it went over. KV is not atomic, so this is a brake on abuse,
 * not an exact count (same approach as worker/login.ts).
 */
export async function excedeLimite(
  kv: KvContador,
  accion: Accion,
  ip: string,
): Promise<boolean> {
  const { max, ventana } = LIMITES_IP[accion];
  const clave = await claveLimite(accion, ip);
  const usados = Number((await kv.get(clave)) ?? "0") || 0;
  if (usados >= max) return true;
  await kv.put(clave, String(usados + 1), { expirationTtl: ventana });
  return false;
}

export const ipDe = (request: Request) =>
  request.headers.get("CF-Connecting-IP") ?? "desconocida";
