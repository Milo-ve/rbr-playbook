import { describe, expect, it } from "vitest";
import {
  crearVista,
  decodificar,
  leerEtiquetas,
  tarjetaGithub,
  tipoPorBytes,
} from "../vista";

const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(80).fill(1)]);

describe("reading a page's sharing tags", () => {
  it("prefers og tags, resolves relative images and decodes entities", () => {
    const e = leerEtiquetas(
      `<head><title>Título &#x2014; HTML</title>
<meta content="/img/og.jpg" property="og:image">
<meta name='twitter:image' content='https://cdn.x.com/t.png'>
<meta property="og:title" content="Taquería &quot;El Güero&quot;">
<meta name="description" content="Pedidos por WhatsApp">
<meta property="og:site_name" content="Güero">`,
      "https://elguero.mx/menu/",
    );
    expect(e).toEqual({
      titulo: 'Taquería "El Güero"',
      descripcion: "Pedidos por WhatsApp",
      sitio: "Güero",
      imagenes: ["https://elguero.mx/img/og.jpg", "https://cdn.x.com/t.png"],
    });
  });

  it("falls back to <title>, cuts long texts and skips non-web image addresses", () => {
    const e = leerEtiquetas(
      `<title>  ${"a".repeat(300)} </title><meta property="og:image" content="javascript:alert(1)">`,
      "https://x.mx/",
    );
    expect([...e.titulo].length).toBe(140);
    expect(e.titulo.endsWith("…")).toBe(true);
    expect(e.imagenes).toEqual([]);
  });

  it("decodes numeric and named entities, leaving unknown ones alone", () => {
    expect(decodificar("a &amp; b &#241; &#xE9; &foo;")).toBe("a & b ñ é &foo;");
  });
});

describe("images", () => {
  it("knows the four photo types by their bytes, and nothing else", () => {
    expect(tipoPorBytes(jpg)).toBe("image/jpeg");
    expect(tipoPorBytes(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image/webp");
    expect(tipoPorBytes(new TextEncoder().encode("GIF89a"))).toBe("image/gif");
    expect(tipoPorBytes(new TextEncoder().encode("<svg></svg>"))).toBeNull();
  });

  it("builds GitHub's card only for a repository address", () => {
    expect(tarjetaGithub("https://github.com/ana/app/tree/main")).toBe(
      "https://opengraph.githubassets.com/rbr/ana/app",
    );
    expect(tarjetaGithub("https://github.com/ana")).toBeNull();
    expect(tarjetaGithub("https://gitlab.com/ana/app")).toBeNull();
  });
});

describe("building a preview", () => {
  const html = (head: string) =>
    new Response(`<html><head>${head}</head></html>`, {
      headers: { "Content-Type": "text/html" },
    });

  it("takes a screenshot only when the page offers no usable image", async () => {
    let capturas = 0;
    const r = await crearVista("https://spa.mx/", {
      fetch: (async () => html("<title>SPA</title>")) as typeof fetch,
      capturar: async () => {
        capturas++;
        return jpg;
      },
    });
    expect(capturas).toBe(1);
    expect(r).toMatchObject({ fuente: "captura", vista: { titulo: "SPA", sitio: "spa.mx" } });
  });

  it("titles a GitHub repository owner/repo", async () => {
    const r = await crearVista("https://github.com/ana/app", {
      fetch: (async () =>
        html('<meta property="og:title" content="GitHub - ana/app: Agenda para tianguis">')) as typeof fetch,
    });
    expect(r.vista).toMatchObject({ titulo: "ana/app", descripcion: "Agenda para tianguis" });
  });

  it("uses the link itself when it points to an image", async () => {
    const r = await crearVista("https://x.mx/foto.jpg", {
      fetch: (async () =>
        new Response(new Uint8Array(jpg), { headers: { "Content-Type": "image/jpeg" } })) as typeof fetch,
    });
    expect(r.fuente).toBe("directa");
    expect(r.imagen?.tipo).toBe("image/jpeg");
  });

  it("gives up on an image bigger than a photo may be", async () => {
    const enorme = new Uint8Array(4 * 1024 * 1024);
    enorme.set(jpg);
    const r = await crearVista("https://x.mx/", {
      fetch: (async (url: string) =>
        url.endsWith("/og.jpg")
          ? new Response(enorme)
          : html('<meta property="og:image" content="/og.jpg">')) as typeof fetch,
    });
    expect(r.imagen).toBeNull();
  });

  it("a screenshot that fails leaves a preview without image", async () => {
    const r = await crearVista("https://x.mx/", {
      fetch: (async () => html("")) as typeof fetch,
      capturar: async () => {
        throw new Error("sin tiempo de navegador");
      },
    });
    expect(r).toMatchObject({ imagen: null, fuente: null, vista: { sitio: "x.mx" } });
  });
});
