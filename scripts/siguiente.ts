import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { today } from "./lib/dates";
import { buildSiguiente, renderSiguiente } from "./lib/siguiente";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { values } = parseArgs({
  options: {
    evento: { type: "string" },
    rol: { type: "string" },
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
      `Uso: npm run siguiente -- --evento ID [--rol ops_central]\nEventos: ${ids.join(", ") || "ninguno"}`,
    );
    process.exit(1);
  }
  console.log(
    renderSiguiente(buildSiguiente(root, id, today(), values.rol), {
      all: Boolean(values.rol),
    }),
  );
} catch (e) {
  console.error(`Error: ${(e as Error).message}`);
  process.exit(1);
}
