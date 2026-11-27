import type { Vista } from "./vista";

/**
 * What one person shares on the community wall, and the rules for accepting it.
 * Every field about the person is optional; nothing asks for a phone or an e-mail.
 */

export const TIPOS = {
  idea: "Mi idea o proyecto",
  servido: "Cómo me ha servido RBR",
  gente: "Gente que conocí o ayudé",
} as const;
export type Tipo = keyof typeof TIPOS;

/** Highest number of times anyone can say they went; past it the answer is ignored as a typo. */
export const MAX_VECES = 99;

/**
 * How many times someone went to an RBR, as a whole number from 1 to MAX_VECES; anything else is
 * no answer. Records saved before the exact number was asked hold "1".."4" or "5+", read as that number.
 */
export function leerVeces(valor: unknown): number | null {
  const texto =
    typeof valor === "number"
      ? String(valor)
      : typeof valor === "string"
        ? valor.trim().replace(/\+$/, "")
        : "";
  if (!/^\d{1,3}$/.test(texto)) return null;
  const n = Number(texto);
  return n >= 1 && n <= MAX_VECES ? n : null;
}

export type Estado = "pendiente" | "aprobado" | "rechazado";

export const LIMITES = {
  texto: 600,
  link: 500,
  nombre: 60,
  ciudad: 60,
  primera: 80,
  /**
   * Bytes per video. The form records or re-encodes at about 1.2 Mbit/s, so a minute weighs about
   * 10 MB; this ceiling only stops a file that skipped compression.
   */
  video: 25 * 1024 * 1024,
  /** Bytes per photo. The form shrinks photos to 1600 px JPEG (a few hundred KB) before sending. */
  foto: 3 * 1024 * 1024,
} as const;

const GB = 1024 ** 3;
/**
 * Storage budget, kept well inside R2's free 10 GB. At `aviso` the moderation page warns; at `tope`
 * the wall stops taking videos and photos (text and links still go in).
 */
export const CUPO = { aviso: 2 * GB, tope: 5 * GB } as const;

/** Photos one aporte can carry. */
export const MAX_FOTOS = 4;

export interface Aporte {
  id: string;
  /** ISO date-time. */
  creado: string;
  estado: Estado;
  tipos: Tipo[];
  texto: string;
  link: string;
  nombre: string;
  ciudad: string;
  /** First RBR they went to, in their own words ("Guadalajara, mayo 2025"). */
  primera: string;
  /** Times they have been to an RBR, null when they did not say. */
  veces: number | null;
  /** Content type of the video stored at `videos/<id>`, when there is one. */
  video?: string;
  /** Ids of the photos stored at `fotos/<id>`, in the order the person chose them. */
  fotos: string[];
  /** Preview of `link` (title and image at `vistas/<id>`), made by the Worker, not by the person. */
  vista?: Vista;
}

/** The part of an Aporte that came from the person, before it gets an id and a state. */
export type Campos = Omit<
  Aporte,
  "id" | "creado" | "estado" | "video" | "fotos" | "vista"
>;

export const ID = /^[0-9a-f]{32}$/;
export const nuevoId = () => crypto.randomUUID().replace(/-/g, "");

/** Trims, drops control characters (keeping line breaks in the long text) and cuts to `max` characters. */
export function limpiar(
  valor: unknown,
  max: number,
  multilinea = false,
): string {
  if (typeof valor !== "string") return "";
  const sinControl = valor
    .replace(/\r\n?/g, "\n")
    .replace(
      multilinea
        ? /[\u0000-\u0009\u000b-\u001f\u007f]/g
        : /[\u0000-\u001f\u007f]/g,
      "",
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return [...sinControl].slice(0, max).join("").trim();
}

/** Only an absolute https link is kept; anything else is an error the person can fix. */
export function limpiarLink(
  valor: unknown,
): { link: string } | { error: string } {
  const texto = limpiar(valor, LIMITES.link);
  if (!texto) return { link: "" };
  const conEsquema = /^[a-z][a-z0-9+.-]*:/i.test(texto)
    ? texto
    : `https://${texto}`;
  try {
    const url = new URL(conEsquema);
    if (url.protocol !== "https:" || !url.hostname.includes("."))
      return {
        error:
          "El link debe empezar con https:// (por ejemplo https://miproyecto.com).",
      };
    return { link: url.toString() };
  } catch {
    return {
      error: "El link no parece una dirección web. Revísalo o déjalo vacío.",
    };
  }
}

export type Validacion =
  | { ok: true; campos: Campos; videoId: string | null; fotoIds: string[] }
  | { ok: false; error: string };

/** Reads the JSON the form sends. Errors are written for the person filling it in. */
export function validar(cuerpo: unknown): Validacion {
  if (!cuerpo || typeof cuerpo !== "object")
    return { ok: false, error: "No llegó el formulario. Intenta de nuevo." };
  const c = cuerpo as Record<string, unknown>;
  if (c.consentimiento !== true)
    return {
      ok: false,
      error: "Marca la casilla de permiso para poder mostrar tu aporte.",
    };

  const tipos = Array.isArray(c.tipos)
    ? [
        ...new Set(
          c.tipos.filter((t): t is Tipo => typeof t === "string" && t in TIPOS),
        ),
      ]
    : [];
  const link = limpiarLink(c.link);
  if ("error" in link) return { ok: false, error: link.error };

  const videoId =
    typeof c.videoId === "string" && ID.test(c.videoId) ? c.videoId : null;
  if (c.videoId != null && c.videoId !== "" && !videoId)
    return {
      ok: false,
      error: "El video no se subió bien. Vuelve a grabarlo o elígelo otra vez.",
    };

  const fotosCrudas = c.fotoIds == null ? [] : c.fotoIds;
  if (
    !Array.isArray(fotosCrudas) ||
    !fotosCrudas.every((f) => typeof f === "string" && ID.test(f))
  )
    return {
      ok: false,
      error: "Las fotos no se subieron bien. Elígelas otra vez.",
    };
  const fotoIds = [...new Set(fotosCrudas as string[])];
  if (fotoIds.length > MAX_FOTOS)
    return { ok: false, error: `Puedes subir hasta ${MAX_FOTOS} fotos.` };

  const campos: Campos = {
    tipos,
    texto: limpiar(c.texto, LIMITES.texto, true),
    link: link.link,
    nombre: limpiar(c.nombre, LIMITES.nombre),
    ciudad: limpiar(c.ciudad, LIMITES.ciudad),
    primera: limpiar(c.primera, LIMITES.primera),
    veces: leerVeces(c.veces),
  };
  if (!campos.texto && !campos.link && !videoId && !fotoIds.length)
    return {
      ok: false,
      error:
        "Escribe algo, deja un link, sube una foto o graba un video: con uno basta.",
    };
  return { ok: true, campos, videoId, fotoIds };
}

/** Fields the admin can correct after an aporte arrives: spelling, a name, a city, a broken link. */
export type CamposEditables = Pick<
  Aporte,
  "texto" | "link" | "nombre" | "ciudad" | "primera" | "veces"
>;

/**
 * Applies an admin's correction with the same cleaning the public form gets. Id, date, state,
 * types, video and photos never change here. Errors are written for the admin.
 */
export function editar(
  a: Aporte,
  cuerpo: Record<string, unknown>,
): { ok: true; aporte: Aporte } | { ok: false; error: string } {
  const link = limpiarLink(cuerpo.link);
  if ("error" in link) return { ok: false, error: link.error };
  const campos: CamposEditables = {
    texto: limpiar(cuerpo.texto, LIMITES.texto, true),
    link: link.link,
    nombre: limpiar(cuerpo.nombre, LIMITES.nombre),
    ciudad: limpiar(cuerpo.ciudad, LIMITES.ciudad),
    primera: limpiar(cuerpo.primera, LIMITES.primera),
    veces: leerVeces(cuerpo.veces),
  };
  if (!campos.texto && !campos.link && !a.video && !a.fotos.length)
    return {
      ok: false,
      error: "El aporte se quedaría vacío: deja el texto o un link.",
    };
  return { ok: true, aporte: { ...a, ...campos } };
}

/** A stored record that does not parse is skipped, never half-shown. */
export function leerAporte(texto: string | null): Aporte | null {
  if (!texto) return null;
  try {
    const a = JSON.parse(texto) as Partial<Aporte>;
    if (
      !a ||
      typeof a.id !== "string" ||
      !ID.test(a.id) ||
      typeof a.creado !== "string"
    )
      return null;
    if (
      a.estado !== "pendiente" &&
      a.estado !== "aprobado" &&
      a.estado !== "rechazado"
    )
      return null;
    return {
      id: a.id,
      creado: a.creado,
      estado: a.estado,
      tipos: Array.isArray(a.tipos)
        ? a.tipos.filter((t): t is Tipo => t in TIPOS)
        : [],
      texto: String(a.texto ?? ""),
      link: String(a.link ?? "").startsWith("https://") ? String(a.link) : "",
      nombre: String(a.nombre ?? ""),
      ciudad: String(a.ciudad ?? ""),
      primera: String(a.primera ?? ""),
      veces: leerVeces(a.veces),
      ...(typeof a.video === "string" ? { video: a.video } : {}),
      fotos: Array.isArray(a.fotos)
        ? a.fotos
            .filter((f): f is string => typeof f === "string" && ID.test(f))
            .slice(0, MAX_FOTOS)
        : [],
      ...leerVista(a.vista),
    };
  } catch {
    return null;
  }
}

/** A stored preview is kept only whole: every field a string, the image one of the four photo types. */
function leerVista(v: unknown): { vista?: Vista } {
  if (!v || typeof v !== "object") return {};
  const x = v as Record<string, unknown>;
  const textos = ["link", "titulo", "descripcion", "sitio", "version"] as const;
  if (!textos.every((k) => typeof x[k] === "string")) return {};
  if (!String(x.link).startsWith("https://") || !/^[0-9a-f]{8,32}$/.test(String(x.version)))
    return {};
  const imagen = typeof x.imagen === "string" ? tipoFoto(x.imagen) : null;
  return {
    vista: {
      link: String(x.link),
      titulo: String(x.titulo),
      descripcion: String(x.descripcion),
      sitio: String(x.sitio),
      version: String(x.version),
      ...(imagen ? { imagen } : {}),
    },
  };
}

const clave = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export interface Resumen {
  aportes: number;
  ciudades: number;
  videos: number;
  /** Sum of the times people say they went to an RBR. */
  asistencias: number;
}

/** Only totals: what the wall says about the community as a whole. */
export function resumir(aportes: Aporte[]): Resumen {
  const ciudades = new Set(aportes.map((a) => clave(a.ciudad)).filter(Boolean));
  const asistencias = aportes.reduce((suma, a) => suma + (a.veces ?? 0), 0);
  return {
    aportes: aportes.length,
    ciudades: ciudades.size,
    videos: aportes.filter((a) => a.video).length,
    asistencias,
  };
}

/** Photo types every browser shows. SVG is never accepted: it can carry script. */
export function tipoFoto(contentType: string | null): string | null {
  const base = (contentType ?? "").split(";")[0]!.trim().toLowerCase();
  return /^image\/(jpeg|png|webp|gif)$/.test(base) ? base : null;
}

/** Video types a phone records or a browser plays; anything else is refused at upload. */
export function tipoVideo(contentType: string | null): string | null {
  const base = (contentType ?? "").split(";")[0]!.trim().toLowerCase();
  return /^video\/(mp4|webm|quicktime|3gpp|x-m4v|ogg)$/.test(base)
    ? base
    : null;
}
