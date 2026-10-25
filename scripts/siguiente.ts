import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { today } from "./lib/dates";
import { buildSiguiente, renderSiguiente } from "./lib/siguiente";
import { projectRoot } from "./lib/root";

const root = projectRoot(import.meta.url);
const { values } = parseArgs({
  options: {
    evento: { type: "string" },
    rol: { type: "string" },
    todas: { type: "boolean", default: false },
  },
});

try {
  const ids = readdirSync(resolve(root, "eventos"), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  const id = values.evento ?? (ids.length === 1 ? ids[0] : undefined);
  if (!id) {
    console.log(
      `Uso: npm run siguiente -- --evento ID [--rol ops_central] [--todas]\nEventos: ${ids.join(", ") || "ninguno"}`,
    );
    process.exit(1);
  }
  console.log(
    renderSiguiente(buildSiguiente(root, id, today(), values.rol, {
        todas: values.todas,
      }), {
      all: Boolean(values.rol),
    }),
  );
} catch (e) {
  console.error(`Error: ${(e as Error).message}`);
  process.exit(1);
}
