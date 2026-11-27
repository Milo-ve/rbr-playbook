/**
 * Link previews: when someone leaves a link, the wall visits it once and keeps a title and an image,
 * so the card shows the page instead of a bare address. The image is copied into our own bucket and
 * served from our origin: the wall never loads anything from the shared site, and the projector does
 * not depend on that site being up during the event.
 *
 * Image, in order: the one the page offers for sharing (og:image, twitter:image), GitHub's card for a
 * repository, and, when the Worker has the Browser Rendering binding, a screenshot of the page.
 */

import { LIMITES, type Aporte } from "./aporte";

export interface Vista {
  /** The link this preview was made for. When the aporte's link changes, the preview is stale. */
  link: string;
  titulo: string;
  descripcion: string;
  sitio: string;
  /** Content type of the image at `vistas/<aporteId>`, when there is one. */
  imagen?: string;
  /** Changes with each image, so browsers and the projector never keep an old one. */
  version: string;
}

/** The preview of the aporte's current link, or null if there is none or it was made for another link. */
export const vistaVigente = (a: Pick<Aporte, "link" | "vista">): Vista | null =>
  a.link && a.vista && a.vista.link === a.link ? a.vista : null;

export const LIMITES_VISTA = {
  titulo: 140,
  descripcion: 220,
  sitio: 60,
  /**
   * Most HTML read looking for the tags. Reading stops at </head>, but some sites (YouTube) put
   * almost a megabyte of script before their tags.
   */
  html: 2 * 1024 * 1024,
  imagen: LIMITES.foto,
  /** Per request, so one slow site cannot hold the Worker. */
  msPagina: 8000,
  msImagen: 8000,
} as const;

/** Some sites only fill their tags for a browser-like agent; this one says who we are. */
const AGENTE =
  "Mozilla/5.0 (compatible; RBRMuroPreview/1.0; vista previa de links del muro de Release Before Ready)";

const ENTIDADES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodificar(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (todo, e: string) => {
    if (e[0] === "#") {
      const n =
        e[1] === "x" || e[1] === "X"
          ? parseInt(e.slice(2), 16)
          : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000
        ? String.fromCodePoint(n)
        : todo;
    }
    return ENTIDADES[e.toLowerCase()] ?? todo;
  });
}

const corto = (texto: string, max: number) => {
  const limpio = decodificar(texto)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const c = [...limpio];
  return c.length > max
    ? `${c
        .slice(0, max - 1)
        .join("")
        .trimEnd()}…`
    : limpio;
};

export interface Etiquetas {
  titulo: string;
  descripcion: string;
  sitio: string;
  imagenes: string[];
}

/** Reads the sharing tags of a page. Relative image addresses are resolved against `base`. */
export function leerEtiquetas(html: string, base: string): Etiquetas {
  const meta = new Map<string, string>();
  for (const [etiqueta] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = new Map<string, string>();
    for (const m of etiqueta.matchAll(
      /([a-z:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/gi,
    ))
      attrs.set(m[1]!.toLowerCase(), m[3] ?? m[4] ?? m[5] ?? "");
    const clave = (
      attrs.get("property") ??
      attrs.get("name") ??
      ""
    ).toLowerCase();
    const valor = attrs.get("content");
    if (clave && valor && !meta.has(clave)) meta.set(clave, valor.trim());
  }
  const tituloHtml = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "";
  const imagenes: string[] = [];
  for (const k of [
    "og:image:secure_url",
    "og:image",
    "og:image:url",
    "twitter:image",
    "twitter:image:src",
  ]) {
    const v = meta.get(k);
    if (!v) continue;
    try {
      const u = new URL(decodificar(v), base);
      if (
        (u.protocol === "https:" || u.protocol === "http:") &&
        !imagenes.includes(u.toString())
      )
        imagenes.push(u.toString());
    } catch {
      /* a broken address is skipped */
    }
  }
  return {
    titulo: corto(
      meta.get("og:title") ?? meta.get("twitter:title") ?? tituloHtml,
      LIMITES_VISTA.titulo,
    ),
    descripcion: corto(
      meta.get("og:description") ??
        meta.get("twitter:description") ??
        meta.get("description") ??
        "",
      LIMITES_VISTA.descripcion,
    ),
    sitio: corto(meta.get("og:site_name") ?? "", LIMITES_VISTA.sitio),
    imagenes,
  };
}

/** GitHub's own card for a repository (owner, name, stars, language). */
export function tarjetaGithub(link: string): string | null {
  try {
    const u = new URL(link);
    if (u.hostname !== "github.com" && u.hostname !== "www.github.com")
      return null;
    const [dueno, repo] = u.pathname.split("/").filter(Boolean);
    if (!dueno || !repo || !/^[\w.-]+$/.test(dueno) || !/^[\w.-]+$/.test(repo))
      return null;
    return `https://opengraph.githubassets.com/rbr/${dueno}/${repo.replace(/\.git$/, "")}`;
  } catch {
    return null;
  }
}

/**
 * The type of an image from its first bytes, never from what the server says: only these four are
 * ever stored and served. SVG is never accepted, it can carry script.
 */
export function tipoPorBytes(b: Uint8Array): string | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
    return "image/jpeg";
  if (
    b.length >= 8 &&
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47
  )
    return "image/png";
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46)
    return "image/gif";
  if (
    b.length >= 12 &&
    String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...b.slice(8, 12)) === "WEBP"
  )
    return "image/webp";
  return null;
}

/** Reads a body up to `max` bytes; past it, gives up and returns null. */
async function leerHasta(
  r: Response,
  max: number,
  cortarSinError = false,
): Promise<Uint8Array | null> {
  if (!r.body) return new Uint8Array();
  const reader = r.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    partes.push(value);
    if (total > max) {
      await reader.cancel().catch(() => {});
      if (!cortarSinError) return null;
      break;
    }
  }
  const out = new Uint8Array(Math.min(total, max));
  let o = 0;
  for (const p of partes) {
    const resto = out.length - o;
    if (resto <= 0) break;
    out.set(p.subarray(0, resto), o);
    o += Math.min(p.length, resto);
  }
  return out;
}

/** The page's text up to </head> (where the sharing tags live), or up to the HTML limit. */
async function leerCabeza(r: Response): Promise<string> {
  if (!r.body) return "";
  const reader = r.body.getReader();
  const decoder = new TextDecoder();
  let texto = "";
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    const antes = texto.length;
    texto += decoder.decode(value, { stream: true });
    // Look only at what just arrived, plus enough of the previous chunk to catch a split tag.
    const fin = texto.slice(Math.max(0, antes - 8)).search(/<\/head\s*>/i);
    if (fin >= 0 || total >= LIMITES_VISTA.html) {
      await reader.cancel().catch(() => {});
      return fin >= 0 ? texto.slice(0, Math.max(0, antes - 8) + fin) : texto;
    }
  }
  return texto + decoder.decode();
}

export type Imagen = { bytes: Uint8Array; tipo: string };

export interface Herramientas {
  fetch: typeof fetch;
  /** Screenshot of a page as JPEG or PNG bytes, or null. Absent when the Worker has no browser. */
  capturar?: (url: string) => Promise<Uint8Array | null>;
}

async function bajarImagen(
  url: string,
  h: Herramientas,
): Promise<Imagen | null> {
  try {
    const r = await h.fetch(url, {
      headers: { "User-Agent": AGENTE, Accept: "image/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(LIMITES_VISTA.msImagen),
    });
    if (!r.ok) return null;
    const bytes = await leerHasta(r, LIMITES_VISTA.imagen);
    if (!bytes || bytes.length < 64) return null;
    const tipo = tipoPorBytes(bytes);
    return tipo ? { bytes, tipo } : null;
  } catch {
    return null;
  }
}

export interface Resultado {
  vista: Omit<Vista, "imagen" | "version">;
  imagen: Imagen | null;
  /** Where the image came from, for the admin and the tests. */
  fuente: "pagina" | "github" | "captura" | "directa" | null;
}

/** Visits a link and builds its preview. Never throws: a site that fails gives a preview without image. */
export async function crearVista(
  link: string,
  h: Herramientas,
): Promise<Resultado> {
  let host = "";
  try {
    host = new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return {
      vista: { link, titulo: "", descripcion: "", sitio: "" },
      imagen: null,
      fuente: null,
    };
  }
  let etiquetas: Etiquetas = {
    titulo: "",
    descripcion: "",
    sitio: "",
    imagenes: [],
  };
  try {
    const r = await h.fetch(link, {
      headers: {
        "User-Agent": AGENTE,
        Accept: "text/html,application/xhtml+xml;q=0.9,image/*;q=0.8,*/*;q=0.5",
        "Accept-Language": "es-MX,es;q=0.9,en;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(LIMITES_VISTA.msPagina),
    });
    const tipo = (r.headers.get("Content-Type") ?? "").toLowerCase();
    if (r.ok && tipo.startsWith("image/")) {
      // The link is itself an image: that is the preview.
      const bytes = await leerHasta(r, LIMITES_VISTA.imagen);
      const t = bytes && tipoPorBytes(bytes);
      if (bytes && t)
        return {
          vista: { link, titulo: "", descripcion: "", sitio: host },
          imagen: { bytes, tipo: t },
          fuente: "directa",
        };
    } else if (r.ok && /html|xml/.test(tipo)) {
      etiquetas = leerEtiquetas(await leerCabeza(r), r.url || link);
    } else {
      await r.body?.cancel().catch(() => {});
    }
  } catch {
    /* unreachable site: the card still shows the address */
  }

  const vista = {
    link,
    titulo: etiquetas.titulo,
    descripcion: etiquetas.descripcion,
    sitio: etiquetas.sitio || host,
  };
  // GitHub titles a repo "GitHub - owner/repo: description"; the card reads better as owner/repo.
  const gh = /^GitHub - ([\w.-]+\/[\w.-]+)(?::\s*(.*))?$/.exec(vista.titulo);
  if (gh && tarjetaGithub(link)) {
    vista.titulo = gh[1]!;
    if (!vista.descripcion && gh[2]) vista.descripcion = gh[2];
  }
  for (const url of etiquetas.imagenes.slice(0, 3)) {
    const imagen = await bajarImagen(url, h);
    if (imagen) return { vista, imagen, fuente: "pagina" };
  }
  const github = tarjetaGithub(link);
  if (github && !etiquetas.imagenes.includes(github)) {
    const imagen = await bajarImagen(github, h);
    if (imagen) {
      if (!vista.titulo) {
        const [d, r] = new URL(link).pathname.split("/").filter(Boolean);
        vista.titulo = `${d}/${r}`;
      }
      return { vista, imagen, fuente: "github" };
    }
  }
  if (h.capturar) {
    try {
      const bytes = await h.capturar(link);
      const tipo = bytes && tipoPorBytes(bytes);
      if (bytes && tipo && bytes.length <= LIMITES_VISTA.imagen)
        return { vista, imagen: { bytes, tipo }, fuente: "captura" };
    } catch {
      /* no browser time left today, or the page would not load */
    }
  }
  return { vista, imagen: null, fuente: null };
}

/**
 * Screenshot with Cloudflare Browser Rendering. Imported only when used, so tests and a Worker
 * without the binding never load puppeteer.
 */
export async function capturarConNavegador(
  navegador: Fetcher,
  url: string,
): Promise<Uint8Array | null> {
  const { default: puppeteer } = await import("@cloudflare/puppeteer");
  const browser = await puppeteer.launch(navegador);
  try {
    const page = await browser.newPage();
    await page.setUserAgent(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 RBRMuroPreview/1.0",
    );
    await page.setViewport({ width: 1200, height: 675 });
    await page.goto(url, { waitUntil: "load", timeout: 15_000 });
    // Apps that draw after load (most of what people build in a day) need a moment.
    await new Promise((r) => setTimeout(r, 1500));
    const bytes = await page.screenshot({ type: "jpeg", quality: 78 });
    return new Uint8Array(bytes);
  } finally {
    await browser.close().catch(() => {});
  }
}
