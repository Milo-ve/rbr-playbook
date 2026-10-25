import { parseArgs } from "node:util";
import { CURRENCIES } from "./lib/stamp";
import { breakEven, loadAverages, renderBreakEven } from "./lib/breakeven";
import { projectRoot } from "./lib/root";

const root = projectRoot(import.meta.url);
const { values } = parseArgs({
  options: {
    asistentes: { type: "string" },
    precio: { type: "string" },
    moneda: { type: "string", default: "USD" },
    tc: { type: "string" },
    cortesias: { type: "string" },
    venue: { type: "string" },
    viaticos: { type: "string" },
    sponsors: { type: "string" },
    "sin-swag": { type: "boolean", default: false },
    contingencia: { type: "boolean", default: false },
  },
});

const num = (name: string, v: string | undefined): number | undefined => {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`--${name} debe ser un número positivo`);
  return n;
};

try {
  const moneda = values.moneda as string;
  if (!(CURRENCIES as readonly string[]).includes(moneda))
    throw new Error(`Moneda no soportada: ${moneda}. Usa ${CURRENCIES.join(", ")}`);
  const tc = moneda === "USD" ? 1 : num("tc", values.tc);
  const asistentes = num("asistentes", values.asistentes);
  if (asistentes === undefined) {
    console.log(
      "Uso: npm run breakeven -- --asistentes 45 [--precio 500] [--moneda MXN --tc <unidades locales por 1 USD>] [--cortesias N] [--venue X] [--viaticos X] [--sponsors X] [--sin-swag] [--contingencia]",
    );
    process.exit(1);
  }
  if (tc === undefined)
    throw new Error(`Con ${moneda} hace falta --tc (unidades de ${moneda} por 1 USD, del día del evento)`);
  console.log(
    renderBreakEven(
      breakEven(loadAverages(root), {
        asistentes,
        precio: num("precio", values.precio),
        tc,
        moneda,
        cortesias: num("cortesias", values.cortesias),
        venue: num("venue", values.venue),
        viaticos: num("viaticos", values.viaticos),
        sponsorsConfirmados: num("sponsors", values.sponsors),
        swag: !values["sin-swag"],
        contingencia: values.contingencia,
      }),
    ),
  );
} catch (e) {
  console.error(`Error: ${(e as Error).message}`);
  process.exit(1);
}
