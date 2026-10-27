import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { loadPackage, type LoadedPackage, type Manifest } from "../scripts/lib/mcp-package";

/** The package as `npm run mcp:paquete -- --json` writes it: the manifest and every file. */
export interface EmbeddedPackage {
  manifest: Manifest;
  files: Record<string, string>;
}

const DIR = "/tmp/rbr-paquete";
let loaded: LoadedPackage | undefined;

function write(embedded: EmbeddedPackage, dir: string): void {
  for (const [path, text] of Object.entries(embedded.files)) {
    const target = join(dir, "content", path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(embedded.manifest));
}

/**
 * Workers have no repository on disk, so the package is bundled with the code and written to
 * scratch space. From there it loads like any other package, hash check included, and the
 * existing readers need no changes.
 */
export function materialize(embedded: EmbeddedPackage, dir = DIR): LoadedPackage {
  write(embedded, dir);
  return loadPackage(dir);
}

/**
 * /tmp in a Worker belongs to one request and is empty in the next, so the files are written
 * again whenever they are missing. The verified documents are kept in memory between requests.
 */
export function getPackage(embedded: EmbeddedPackage, dir = DIR): LoadedPackage {
  if (!loaded) loaded = materialize(embedded, dir);
  else if (!existsSync(join(dir, "manifest.json"))) write(embedded, dir);
  return loaded;
}
