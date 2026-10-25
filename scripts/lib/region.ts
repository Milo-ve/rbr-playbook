import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseFrontmatter } from "./frontmatter";

export const LANGUAGES = ["es", "en", "pt"] as const;

export interface Region {
  pais: string;
  nombre: string;
  moneda: string;
  idioma: string;
}

/** Reads the header of a region file. Throws a message that names the missing key. */
export function parseRegion(markdown: string, file: string): Region {
  const fm = parseFrontmatter(markdown);
  if (fm?.type !== "region") throw new Error(`${file}: falta type: region`);
  const out: Record<string, string> = {};
  for (const k of ["pais", "nombre", "moneda", "idioma"] as const) {
    const v = fm[k];
    if (typeof v !== "string" || v === "")
      throw new Error(`${file}: falta ${k} en el encabezado`);
    out[k] = v;
  }
  return out as unknown as Region;
}

/** Country codes that have a region file (the template `_plantilla.md` is not one). */
export function listRegions(root: string): string[] {
  const dir = join(root, "_playbook", "regiones");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith(".md") && !n.startsWith("_"))
    .map((n) => n.slice(0, -3))
    .sort();
}

export function loadRegion(root: string, code: string): Region {
  const known = listRegions(root);
  if (!known.includes(code)) {
    throw new Error(
      `No existe la región "${code}". Regiones: ${known.join(", ") || "ninguna"}. Para agregar una, copia _playbook/regiones/_plantilla.md.`,
    );
  }
  const file = join("_playbook", "regiones", `${code}.md`);
  return parseRegion(readFileSync(join(root, file), "utf8"), file);
}
