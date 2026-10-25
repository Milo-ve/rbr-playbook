import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import { breakEven, loadAverages, parseAverages, renderBreakEven } from "../lib/breakeven";

const REAL = resolve(__dirname, "..", "..");
const avg = {
  asistentes: 60, boleto_usd: 30, pct_paga: 80, stripe_pct: 5, comida_supplies_usd: 10,
  swag_usd: 20, venue_usd: 100, colchon_pct: 10, contingencia_pct: 10,
};

describe("parseAverages", () => {
  it("reads numbers and treats a dash as missing", () => {
    const md = "| Clave | Valor | Unidad |\n|---|---:|---|\n| a | 4.2 | % |\n| b | — | USD |\n";
    expect(parseAverages(md)).toEqual({ a: 4.2, b: null });
  });
  it("rejects a non-numeric value and a missing table", () => {
    expect(() => parseAverages("| Clave | Valor |\n|---|---|\n| a | mucho |\n")).toThrow(/inválido/);
    expect(() => parseAverages("sin tabla")).toThrow(/tabla/);
  });
  it("loads the real table with the keys the calculator needs", () => {
    const a = loadAverages(REAL);
    for (const k of ["boleto_usd", "pct_paga", "stripe_pct", "comida_supplies_usd", "swag_usd", "venue_usd", "colchon_pct"])
      expect(typeof a[k]).toBe("number");
    expect(a["sponsors_edicion_usd"]).toBeNull();
  });
});

describe("breakEven", () => {
  // 50 attendees, 10% buffer -> 55 people; 20% complimentary -> 10; 40 paid.
  const base = { asistentes: 50, tc: 1, moneda: "USD", precio: 30 };

  it("shows each calculation and the break even", () => {
    const b = breakEven(avg, base);
    expect(b.personas).toBe(55);
    expect(b.cortesias).toBe(10);
    expect(b.boletosPagados).toBe(40);
    expect(b.ingresos[0]).toMatchObject({ local: 1200, cuenta: "40 boletos pagados × 30 USD" });
    expect(b.ticketsNetos).toBe(1140); // 1200 - 5%
    // venue 100 + food 550 + swag 1100 = 1750
    expect(b.totalCostos).toBe(1750);
    expect(b.breakEven).toBe(610);
    expect(b.boletosParaCubrir).toBe(Math.ceil(1750 / 28.5));
  });

  it("uses given values over averages and leaves swag out on request", () => {
    const b = breakEven(avg, { ...base, venue: 0, swag: false, cortesias: 5 });
    expect(b.costos.map((l) => l.concepto)).toEqual(["Venue", "Comida y supplies"]);
    expect(b.costos[0]).toMatchObject({ local: 0, promedio: false });
    expect(b.costos[1]?.promedio).toBe(true);
    expect(b.boletosPagados).toBe(45);
  });

  it("converts averages with the exchange rate", () => {
    const b = breakEven(avg, { asistentes: 50, tc: 20, moneda: "MXN", precio: 600, venue: 0, swag: false });
    expect(b.costos[1]?.local).toBe(55 * 10 * 20);
    expect(b.avisos.join(" ")).toMatch(/provisional/);
  });

  it("reports an excess instead of a negative break even", () => {
    const b = breakEven(avg, { ...base, precio: 500, venue: 0, swag: false });
    expect(b.breakEven).toBe(0);
    expect(b.excedente).toBeGreaterThan(0);
    expect(renderBreakEven(b)).toMatch(/excedente/);
  });

  it("adds contingency, travel and what is left after confirmed sponsors", () => {
    const b = breakEven(avg, { ...base, viaticos: 200, contingencia: true, sponsorsConfirmados: 300 });
    expect(b.totalCostos).toBe(Math.round(1950 * 1.1 * 100) / 100);
    expect(b.faltaPorConseguir).toBe(Math.max(0, b.breakEven - 300));
    expect(b.avisos.join(" ")).not.toMatch(/Viáticos no incluidos/);
  });

  it("warns when the paid tickets cannot cover the costs", () => {
    const b = breakEven(avg, { ...base, precio: 5 });
    expect(b.avisos.join(" ")).toMatch(/no alcanzan los boletos/);
  });

  it("rejects bad input and missing averages", () => {
    expect(() => breakEven(avg, { ...base, asistentes: 0 })).toThrow(/mayor que 0/);
    expect(() => breakEven(avg, { ...base, tc: 0 })).toThrow(/--tc/);
    expect(() => breakEven(avg, { ...base, cortesias: 50 })).toThrow(/cortesías/);
    expect(() => breakEven({ ...avg, venue_usd: null }, base)).toThrow(/venue_usd/);
  });
});
