import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  collectPackage,
  gitSource,
  worktreeSource,
  writePackage,
} from "./lib/mcp-package";
import { projectRoot } from "./lib/root";

const root = projectRoot(import.meta.url);
const { values } = parseArgs({
  options: {
    rev: { type: "string", default: "HEAD" },
    salida: { type: "string", default: "dist/mcp-content" },
    "copia-de-trabajo": { type: "boolean", default: false },
    json: { type: "string" },
  },
});

try {
  const source = values["copia-de-trabajo"]
    ? worktreeSource(root)
    : gitSource(root, values.rev);
  const result = collectPackage(source);
  const out = resolve(root, values.salida ?? "dist/mcp-content");
  writePackage(out, result);
  if (values.json) {
    // One file with every document, for the Worker bundle.
    const file = resolve(root, values.json);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      JSON.stringify({ manifest: result.manifest, files: Object.fromEntries(result.files) }),
    );
  }
  const { manifest } = result;
  console.log(
    `Paquete ${manifest.version}: ${manifest.docs.length} documentos, ${manifest.eventos.length} evento(s), ${result.omitidos} archivos fuera.`,
  );
  console.log(
    `Origen: ${manifest.origen === "git" ? `revisión ${manifest.revision.slice(0, 7)}` : "copia de trabajo (solo para probar)"}`,
  );
  console.log(`Escrito en ${out}`);
} catch (e) {
  console.error(`Error: ${(e as Error).message}`);
  console.error("Se conserva el último paquete válido, si había uno.");
  process.exit(1);
}
