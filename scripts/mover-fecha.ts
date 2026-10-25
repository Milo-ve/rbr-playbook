import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { buildIndex } from "./lib/index-builder";
import { moveEvent, renderMove } from "./lib/move-event";
import { projectRoot } from "./lib/root";

const root = projectRoot(import.meta.url);
const { values } = parseArgs({
  options: {
    evento: { type: "string" },
    fecha: { type: "string" },
    simular: { type: "boolean", default: false },
  },
});

if (!values.evento || !values.fecha) {
  console.log(
    "Uso: npm run mover-fecha -- --evento 2026-11-28-SLP --fecha AAAA-MM-DD [--simular]",
  );
  process.exit(1);
}

try {
  const report = moveEvent({
    root,
    id: values.evento,
    date: values.fecha,
    dryRun: values.simular,
  });
  if (!values.simular) {
    mkdirSync(resolve(root, "_index"), { recursive: true });
    writeFileSync(resolve(root, "_index", "eventos.md"), buildIndex(root));
  }
  console.log(renderMove(report, values.simular ?? false));
} catch (e) {
  console.error(`Error: ${(e as Error).message}`);
  process.exit(1);
}
