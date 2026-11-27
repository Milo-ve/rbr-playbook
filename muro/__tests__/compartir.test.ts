import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { formPage } from "../paginas";

describe("vista previa del enlace", () => {
  it("anuncia una imagen pública real, ligera y con las dimensiones declaradas, sin ejecutar JS", async () => {
    const dom = new JSDOM(formPage());
    try {
      const doc = dom.window.document;
      const meta = (p: string) => doc.querySelector(`meta[property="${p}"]`)?.getAttribute("content");
      const sitio = new URL(meta("og:url")!);
      const portada = new URL(meta("og:image")!);
      expect(sitio.protocol).toBe("https:");
      expect(sitio.host).toBe("rbr-muro.vravura.workers.dev");
      expect(portada.origin).toBe(sitio.origin);
      expect(meta("og:image:alt")).toContain("Comparte tu experiencia");
      expect(doc.querySelectorAll('meta[property="og:image"]')).toHaveLength(1);
      expect(doc.querySelector('meta[name="twitter:card"]')?.getAttribute("content")).toBe("summary_large_image");
      const raiz = resolve(import.meta.dirname, "../../eventos/2026-11-28-SLP/02_adquisicion/output/muro-portada/public");
      const bytes = readFileSync(resolve(raiz, "." + portada.pathname));
      expect(bytes.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
      // Read the JPEG's start-of-frame header, without a native image dependency in the test suite.
      let ancho = 0, alto = 0;
      for (let i = 2; i + 8 < bytes.length;) {
        const marcador = bytes[i + 1]!;
        if ([0xc0, 0xc1, 0xc2].includes(marcador)) {
          alto = bytes.readUInt16BE(i + 5); ancho = bytes.readUInt16BE(i + 7); break;
        }
        const largo = bytes.readUInt16BE(i + 2);
        if (bytes[i] !== 0xff || largo < 2) break;
        i += 2 + largo;
      }
      expect(ancho).toBe(Number(meta("og:image:width")));
      expect(alto).toBe(Number(meta("og:image:height")));
      expect(ancho).toBe(1200);
      expect(alto).toBe(630);
      expect(bytes.length).toBeLessThan(300_000);
    } finally { dom.window.close(); }
  });
});
