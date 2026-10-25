import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { findTable, parseTables } from "./md-table";

export type Averages = Record<string, number | null>;

/** Reads the `Clave | Valor` table of `promedios.md`. A dash means the value is missing. */
export function parseAverages(markdown: string): Averages {
  const table = findTable(parseTables(markdown), "Clave", "Valor");
  if (!table) throw new Error("promedios.md no tiene la tabla Clave | Valor");
  const out: Averages = {};
  for (const r of table.rows) {
    const key = r["Clave"] ?? "";
    const raw = (r["Valor"] ?? "").trim();
    if (raw === "" || raw === "—") out[key] = null;
    else if (Number.isFinite(Number(raw))) out[key] = Number(raw);
    else throw new Error(`promedios.md: valor inválido en ${key}: "${raw}"`);
  }
  return out;
}

export function loadAverages(root: string): Averages {
  const file = join(root, "_playbook", "pilares", "finanzas", "promedios.md");
  if (!existsSync(file)) throw new Error(`No existe ${file}`);
  return parseAverages(readFileSync(file, "utf8"));
}

export interface BreakEvenInput {
  /** Attendee goal. */
  asistentes: number;
  /** Ticket price in local currency; default is the USD average times `tc`. */
  precio?: number;
  /** Local currency units per 1 USD. */
  tc: number;
  moneda: string;
  /** Given complimentary tickets; default is derived from `pct_paga`. */
  cortesias?: number;
  /** Venue cost in local currency; 0 = in kind. */
  venue?: number;
  swag?: boolean;
  /** Travel costs in local currency; not in the averages. */
  viaticos?: number;
  contingencia?: boolean;
  /** Sponsors already confirmed, local currency, to show what is left. */
  sponsorsConfirmados?: number;
}

export interface Line {
  concepto: string;
  /** The arithmetic, shown so nothing comes from memory. */
  cuenta: string;
  local: number;
  /** True when the number is an average, not a figure someone gave. */
  promedio: boolean;
}

export interface BreakEven {
  moneda: string;
  tc: number;
  personas: number;
  boletosPagados: number;
  cortesias: number;
  costos: Line[];
  ingresos: Line[];
  totalCostos: number;
  ticketsNetos: number;
  /** Costs minus net tickets; 0 when tickets alone cover the costs. */
  breakEven: number;
  /** Positive when tickets cover the costs with room to spare. */
  excedente: number;
  /** Paid tickets needed so tickets alone cover the costs. */
  boletosParaCubrir: number | null;
  faltaPorConseguir: number | null;
  avisos: string[];
}

const need = (a: Averages, key: string): number => {
  const v = a[key];
  if (v === null || v === undefined)
    throw new Error(`Falta el promedio "${key}" en promedios.md`);
  return v;
};
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Estimates the break even with the averages. Every line carries its calculation. */
export function breakEven(a: Averages, i: BreakEvenInput): BreakEven {
  if (!(i.asistentes > 0)) throw new Error("--asistentes debe ser mayor que 0");
  if (!(i.tc > 0)) throw new Error("--tc debe ser mayor que 0");
  const m = i.moneda;
  const avisos: string[] = [
    "Estimación con promedios: no son cotizaciones. Reemplaza cada línea marcada [promedio] cuando haya un valor real.",
  ];
  if (m !== "USD") avisos.push(`Tipo de cambio ${i.tc} ${m} por USD: provisional si el evento es futuro.`);

  const colchon = need(a, "colchon_pct");
  // Integer math: 50 * 1.1 is 55.00000000000001 in floating point and would round up to 56.
  const personas = Math.ceil((i.asistentes * (100 + colchon)) / 100);
  const pctPaga = need(a, "pct_paga");
  const cortesias = i.cortesias ?? Math.round(i.asistentes * (1 - pctPaga / 100));
  if (cortesias >= i.asistentes) throw new Error("Las cortesías no pueden ser todos los asistentes");
  const boletosPagados = i.asistentes - cortesias;
  if (i.cortesias === undefined)
    avisos.push(`Cortesías estimadas con ${pctPaga}% que paga. Si ya se dieron, pasa --cortesias N.`);

  const precioDado = i.precio !== undefined;
  const precio = i.precio ?? r2(need(a, "boleto_usd") * i.tc);
  const bruto = r2(boletosPagados * precio);
  const stripePct = need(a, "stripe_pct");
  const stripe = r2((bruto * stripePct) / 100);
  avisos.push("La comisión de Stripe usa solo el porcentaje; los fijos por boleto no están en las fuentes.");

  const ingresos: Line[] = [
    { concepto: "Tickets brutos", cuenta: `${boletosPagados} boletos pagados × ${precio} ${m}`, local: bruto, promedio: !precioDado },
    { concepto: "Comisión de Stripe", cuenta: `${bruto} × ${stripePct}%`, local: -stripe, promedio: false },
  ];
  const ticketsNetos = r2(bruto - stripe);

  const costos: Line[] = [];
  const venueDado = i.venue !== undefined;
  const venue = i.venue ?? r2(need(a, "venue_usd") * i.tc);
  costos.push({ concepto: "Venue", cuenta: venueDado ? (venue === 0 ? "en especie" : "dado por quien lidera") : `${need(a, "venue_usd")} USD × ${i.tc}`, local: venue, promedio: !venueDado });
  const comida = r2(personas * need(a, "comida_supplies_usd") * i.tc);
  costos.push({ concepto: "Comida y supplies", cuenta: `${personas} personas (meta ${i.asistentes} + ${colchon}%) × ${need(a, "comida_supplies_usd")} USD × ${i.tc}`, local: comida, promedio: true });
  if (i.swag !== false) {
    const swag = r2(personas * need(a, "swag_usd") * i.tc);
    costos.push({ concepto: "Swag", cuenta: `${personas} personas × ${need(a, "swag_usd")} USD × ${i.tc}`, local: swag, promedio: true });
  }
  if (i.viaticos !== undefined) {
    costos.push({ concepto: "Viáticos", cuenta: "dado por quien lidera", local: i.viaticos, promedio: false });
  } else {
    avisos.push("Viáticos no incluidos: dependen de la ciudad. Pasa --viaticos X si viaja alguien del equipo central.");
  }
  let subtotal = r2(costos.reduce((s, l) => s + l.local, 0));
  if (i.contingencia) {
    const c = r2((subtotal * need(a, "contingencia_pct")) / 100);
    costos.push({ concepto: "Contingencia", cuenta: `${subtotal} × ${need(a, "contingencia_pct")}%`, local: c, promedio: true });
    subtotal = r2(subtotal + c);
  }
  const totalCostos = subtotal;

  const diff = r2(totalCostos - ticketsNetos);
  const breakEven = Math.max(0, diff);
  const neto = precio * (1 - stripePct / 100);
  const boletosParaCubrir = neto > 0 ? Math.ceil(totalCostos / neto) : null;
  if (boletosParaCubrir !== null && boletosParaCubrir > i.asistentes - cortesias)
    avisos.push(`Con esta meta no alcanzan los boletos: harían falta ${boletosParaCubrir} pagados y hay ${boletosPagados}.`);

  return {
    moneda: m, tc: i.tc, personas, boletosPagados, cortesias, costos, ingresos,
    totalCostos, ticketsNetos, breakEven, excedente: diff < 0 ? r2(-diff) : 0,
    boletosParaCubrir,
    faltaPorConseguir: i.sponsorsConfirmados === undefined ? null : Math.max(0, r2(breakEven - i.sponsorsConfirmados)),
    avisos,
  };
}

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 0 });

export function renderBreakEven(b: BreakEven): string {
  const usd = (n: number) => (b.moneda === "USD" ? "" : ` (${fmt(r2(n / b.tc))} USD)`);
  const row = (l: Line) => `  ${l.concepto.padEnd(20)} ${fmt(l.local).padStart(12)} ${b.moneda}${l.promedio ? " [promedio]" : ""}\n      ${l.cuenta}`;
  const out = [
    `Personas para comida, supplies y swag: ${b.personas}. Boletos pagados: ${b.boletosPagados}. Cortesías: ${b.cortesias}.`,
    "",
    "Ingresos por tickets",
    ...b.ingresos.map(row),
    `  ${"Tickets netos".padEnd(20)} ${fmt(b.ticketsNetos).padStart(12)} ${b.moneda}${usd(b.ticketsNetos)}`,
    "",
    "Costos",
    ...b.costos.map(row),
    `  ${"Total de costos".padEnd(20)} ${fmt(b.totalCostos).padStart(12)} ${b.moneda}${usd(b.totalCostos)}`,
    "",
    b.breakEven > 0
      ? `BREAK EVEN de sponsors: ${fmt(b.breakEven)} ${b.moneda}${usd(b.breakEven)}  (costos ${fmt(b.totalCostos)} − tickets netos ${fmt(b.ticketsNetos)})`
      : `Los tickets cubren los costos con un excedente de ${fmt(b.excedente)} ${b.moneda}${usd(b.excedente)}. No se necesitan sponsors para el break even.`,
  ];
  if (b.boletosParaCubrir !== null)
    out.push(`Boletos pagados para cubrir los costos solo con tickets: ${b.boletosParaCubrir}.`);
  if (b.faltaPorConseguir !== null)
    out.push(`Falta por conseguir tras los sponsors confirmados: ${fmt(b.faltaPorConseguir)} ${b.moneda}${usd(b.faltaPorConseguir)}.`);
  out.push("", ...b.avisos.map((a) => `Aviso: ${a}`));
  return out.join("\n");
}
