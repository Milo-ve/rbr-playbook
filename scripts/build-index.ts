import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildIndex } from "./lib/index-builder";
import { projectRoot } from "./lib/root";

const root = projectRoot(import.meta.url);
mkdirSync(resolve(root, "_index"), { recursive: true });
writeFileSync(resolve(root, "_index", "eventos.md"), buildIndex(root));
console.log("Índice reconstruido: _index/eventos.md");
