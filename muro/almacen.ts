import { leerAporte, type Aporte } from "./aporte";

/**
 * Where each thing lives in the bucket. One aporte and its video share an id.
 * A photo has its own id; `duenos/<fotoId>` holds the id of the aporte that claimed it, so a photo
 * belongs to one aporte only and serving it can check that aporte's state.
 */
export const claveAporte = (id: string) => `aportes/${id}.json`;
export const claveVideo = (id: string) => `videos/${id}`;
export const claveFoto = (id: string) => `fotos/${id}`;
export const claveDueno = (fotoId: string) => `duenos/${fotoId}`;
/** The link preview image of one aporte, under the aporte's id. */
export const claveVista = (id: string) => `vistas/${id}`;

/** The aporte a photo belongs to, or null when nobody has claimed it yet. */
export async function duenoDeFoto(r2: R2Bucket, fotoId: string): Promise<string | null> {
  const obj = await r2.get(claveDueno(fotoId));
  return obj ? (await obj.text()).trim() || null : null;
}

/** Everything stored for one aporte: its record, its video and its photos with their claims. */
export const clavesDeAporte = (a: Aporte) => [
  claveAporte(a.id),
  claveVideo(a.id),
  claveVista(a.id),
  ...a.fotos.flatMap((f) => [claveFoto(f), claveDueno(f)]),
];

export async function guardarAporte(r2: R2Bucket, a: Aporte): Promise<void> {
  await r2.put(claveAporte(a.id), JSON.stringify(a), {
    httpMetadata: { contentType: "application/json" },
  });
}

export async function obtenerAporte(
  r2: R2Bucket,
  id: string,
): Promise<Aporte | null> {
  const obj = await r2.get(claveAporte(id));
  return obj ? leerAporte(await obj.text()) : null;
}

/** Every key under a prefix, following R2's pages. */
export async function listarClaves(
  r2: R2Bucket,
  prefix: string,
): Promise<string[]> {
  const claves: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await r2.list({ prefix, cursor, limit: 1000 });
    claves.push(...page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return claves;
}

/** Bytes stored in the whole bucket, following R2's pages. R2 lists consistently, so this is exact. */
export async function bytesUsados(r2: R2Bucket): Promise<number> {
  let total = 0;
  let cursor: string | undefined;
  do {
    const page = await r2.list({ cursor, limit: 1000 });
    for (const o of page.objects) total += o.size;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return total;
}

/** All aportes, newest first. A record that does not parse is left out. */
export async function listarAportes(r2: R2Bucket): Promise<Aporte[]> {
  const claves = await listarClaves(r2, "aportes/");
  const aportes = await Promise.all(
    claves.map(async (k) => {
      const obj = await r2.get(k);
      return obj ? leerAporte(await obj.text()) : null;
    }),
  );
  return aportes
    .filter((a): a is Aporte => a !== null)
    .sort((a, b) => b.creado.localeCompare(a.creado));
}

/** Videos that were uploaded but never got an aporte (the person closed the page before sending). */
export async function videosHuerfanos(r2: R2Bucket): Promise<string[]> {
  const [videos, aportes] = await Promise.all([
    listarClaves(r2, "videos/"),
    listarClaves(r2, "aportes/"),
  ]);
  const conAporte = new Set(
    aportes.map((k) => k.slice("aportes/".length, -".json".length)),
  );
  return videos
    .map((k) => k.slice("videos/".length))
    .filter((id) => !conAporte.has(id));
}

/** Photos uploaded but never claimed by an aporte. */
export async function fotosHuerfanas(r2: R2Bucket): Promise<string[]> {
  const [fotos, duenos] = await Promise.all([listarClaves(r2, "fotos/"), listarClaves(r2, "duenos/")]);
  const reclamadas = new Set(duenos.map((k) => k.slice("duenos/".length)));
  return fotos.map((k) => k.slice("fotos/".length)).filter((id) => !reclamadas.has(id));
}

/** Serves a stored photo. Only the four image types tipoFoto accepts ever get here. */
export const servirFoto = (r2: R2Bucket, id: string) =>
  servirImagen(r2, claveFoto(id));

/** Serves a stored image: a photo, or a link preview (also only the four types, checked by its bytes). */
export async function servirImagen(r2: R2Bucket, clave: string): Promise<Response> {
  const obj = await r2.get(clave);
  if (!obj || !("body" in obj)) return new Response("No encontrado", { status: 404 });
  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType ?? "image/jpeg",
      "Content-Length": String(obj.size),
      "Cache-Control": "private, max-age=300",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export type Rango = { offset: number; length: number };

/**
 * Reads a single-range `Range` header. `null`: no header, send everything.
 * "invalido": a range the file cannot satisfy, answered with 416.
 */
export function parseRange(
  header: string | null,
  size: number,
): Rango | null | "invalido" {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return "invalido";
  if (m[1] === "") {
    const sufijo = Number(m[2]);
    if (sufijo === 0) return "invalido";
    const length = Math.min(sufijo, size);
    return { offset: size - length, length };
  }
  const inicio = Number(m[1]);
  const fin = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (inicio >= size || fin < inicio) return "invalido";
  return { offset: inicio, length: fin - inicio + 1 };
}

/** Serves a stored video with byte ranges: Safari and iOS will not play a video without them. */
export async function servirVideo(
  r2: R2Bucket,
  id: string,
  request: Request,
): Promise<Response> {
  const head = await r2.head(claveVideo(id));
  if (!head) return new Response("No encontrado", { status: 404 });
  const size = head.size;
  const rango = parseRange(request.headers.get("Range"), size);
  const headers = new Headers({
    "Content-Type": head.httpMetadata?.contentType ?? "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=300",
    "Content-Disposition": "inline",
    "X-Content-Type-Options": "nosniff",
  });
  if (rango === "invalido") {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  const obj = await r2.get(
    claveVideo(id),
    rango ? { range: rango } : undefined,
  );
  if (!obj || !("body" in obj))
    return new Response("No encontrado", { status: 404 });
  if (!rango) {
    headers.set("Content-Length", String(size));
    return new Response(request.method === "HEAD" ? null : obj.body, {
      status: 200,
      headers,
    });
  }
  headers.set(
    "Content-Range",
    `bytes ${rango.offset}-${rango.offset + rango.length - 1}/${size}`,
  );
  headers.set("Content-Length", String(rango.length));
  return new Response(request.method === "HEAD" ? null : obj.body, {
    status: 206,
    headers,
  });
}
