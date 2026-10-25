import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runChecks } from "../lib/check";
import { daysBetween } from "../lib/dates";
import { listRegions, loadRegion, parseRegion } from "../lib/region";
import {
  isAnswered,
  loadEventContext,
  loadPreguntas,
  parseDestino,
  parsePreguntas,
  pendientes,
  readLedger,
  type EventContext,
  type Pregunta,
} from "../lib/respuestas";
import { buildSiguiente, renderSiguiente } from "../lib/siguiente";
import { markTask } from "../lib/mark";
import { stampEvent } from "../lib/stamp";

const REAL = resolve(__dirname, "..", "..");
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "rbr-resp-"));
  cpSync(join(REAL, "_playbook"), join(root, "_playbook"), { recursive: true });
  cpSync(join(REAL, "_templates"), join(root, "_templates"), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const base = (over = {}) => ({
  root,
  city: "Ciudad Prueba",
  code: "PRU",
  date: "2027-03-20",
  country: "mx",
  newCity: true,
  model: "community-led" as const,
  today: "2027-01-01",
  ...over,
});

describe("parseDestino", () => {
  it("reads every kind", () => {
    expect(parseDestino("stamp")).toEqual({ kind: "stamp" });
    expect(parseDestino("respuesta")).toEqual({ kind: "respuesta" });
    expect(parseDestino("privado")).toEqual({ kind: "privado" });
    expect(parseDestino("ficha:meta_asistentes")).toEqual({ kind: "ficha", key: "meta_asistentes" });
    expect(parseDestino("tabla:Precio del boleto")).toEqual({ kind: "tabla", campo: "Precio del boleto" });
    expect(parseDestino("salida:00_alta/output/roles.md")).toEqual({ kind: "salida", path: "00_alta/output/roles.md" });
  });
  it("rejects an unknown destination", () => {
    expect(() => parseDestino("nube")).toThrow(/desconocido/);
  });
});

describe("parsePreguntas", () => {
  const head = "| ID | Pregunta | Para qué | Obligatoria | Destino |\n|---|---|---|---|---|\n";
  it("reads a row", () => {
    const [q] = parsePreguntas(`${head}| A01 | ¿Giro? | x | sí | \`tabla:Giro de la edición\` |`, "adquisicion");
    expect(q).toMatchObject({ id: "A01", pilar: "adquisicion", obligatoria: true });
  });
  it("names the pilar and ID of a bad row", () => {
    expect(() => parsePreguntas(`${head}| A01 | ¿Giro? | x | tal vez | \`respuesta\` |`, "adquisicion")).toThrow(/adquisicion A01.*sí o no/);
    expect(() => parsePreguntas(`${head}| A01 | ¿Giro? | x | sí | nube |`, "adquisicion")).toThrow(/adquisicion A01/);
  });
});

describe("the real question banks", () => {
  it("load, have unique IDs and cover every pilar that has questions", () => {
    const qs = loadPreguntas(join(REAL, "_playbook"));
    expect(new Set(qs.map((q) => q.pilar))).toEqual(
      new Set(["nucleo", "finanzas", "adquisicion", "sponsors", "operaciones", "participantes"]),
    );
    expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
  });
});

describe("isAnswered", () => {
  const ctx = (over: Partial<EventContext> = {}): EventContext => ({
    evento: "---\nmeta_asistentes: 45\nmeta_sponsors_usd:\n---\n| Campo | Valor |\n|---|---|\n| Precio del boleto | $500 MXN |\n| Horario | por confirmar |\n| Venue | (vacío) |\n",
    respuestas: "| ID | Respuesta |\n|---|---|\n| F05 | por confirmar |\n| F05 | RBR adelanta |\n| F03 | en private/presupuesto.md |\n| A06 | por confirmar |\n",
    hasFile: (p) => p === "00_alta/output/roles.md",
    ...over,
  });
  const q = (destino: string): Pregunta => ({ id: "X01", pilar: "x", texto: "", paraQue: "", obligatoria: true, destino: parseDestino(destino), desde: null });

  it("ficha: needs a value", () => {
    expect(isAnswered(q("ficha:meta_asistentes"), ctx())).toBe(true);
    expect(isAnswered(q("ficha:meta_sponsors_usd"), ctx())).toBe(false);
    expect(isAnswered(q("ficha:no_existe"), ctx())).toBe(false);
  });
  it("tabla: placeholders and empty values do not count", () => {
    expect(isAnswered(q("tabla:Precio del boleto"), ctx())).toBe(true);
    expect(isAnswered(q("tabla:Horario"), ctx())).toBe(false);
    expect(isAnswered(q("tabla:Venue"), ctx())).toBe(false);
    expect(isAnswered(q("tabla:Registro"), ctx())).toBe(false);
  });
  it("respuesta: the last row wins and por confirmar stays pending", () => {
    expect(readLedger(ctx().respuestas).get("F05")).toBe("RBR adelanta");
    expect(isAnswered({ ...q("respuesta"), id: "F05" }, ctx())).toBe(true);
    expect(isAnswered({ ...q("respuesta"), id: "A06" }, ctx())).toBe(false);
    expect(isAnswered({ ...q("respuesta"), id: "Z99" }, ctx({ respuestas: null }))).toBe(false);
  });
  it("privado: only 'en private/' counts", () => {
    expect(isAnswered({ ...q("privado"), id: "F03" }, ctx())).toBe(true);
    expect(isAnswered({ ...q("privado"), id: "F04" }, ctx())).toBe(false);
  });
  it("salida: the file must exist", () => {
    expect(isAnswered(q("salida:00_alta/output/roles.md"), ctx())).toBe(true);
    expect(isAnswered(q("salida:03_sponsors/output/sponsors.md"), ctx())).toBe(false);
  });
  it("pendientes lists only what is unanswered", () => {
    const list = [q("stamp"), q("ficha:meta_sponsors_usd")];
    expect(pendientes(list, ctx())).toHaveLength(1);
  });
});

describe("regions", () => {
  it("lists real regions without the template, and reads Mexico", () => {
    expect(listRegions(REAL)).toContain("mx");
    expect(listRegions(REAL)).not.toContain("_plantilla");
    expect(loadRegion(REAL, "mx")).toMatchObject({ pais: "mx", moneda: "MXN", idioma: "es" });
  });
  it("names the missing key and the known regions", () => {
    expect(() => parseRegion("---\ntype: region\npais: xx\n---", "xx.md")).toThrow(/falta nombre/);
    expect(() => loadRegion(REAL, "zz")).toThrow(/Regiones: mx/);
  });
});

describe("stamp with --pais", () => {
  it("takes currency, country and language from the region", () => {
    const r = stampEvent(base());
    const evento = readFileSync(join(r.dir, "EVENTO.md"), "utf8");
    expect(evento).toContain('moneda_local: "MXN"');
    expect(evento).toContain("pais: mx");
    expect(evento).toContain("idioma: es");
    expect(evento).not.toContain("{{");
    expect(readFileSync(join(r.dir, "respuestas.md"), "utf8")).toContain("Respuestas de Ciudad Prueba");
    expect(readFileSync(join(r.dir, "dudas.md"), "utf8")).toContain("Dudas de Ciudad Prueba");
  });
  it("an explicit currency wins over the region's", () => {
    const r = stampEvent(base({ currency: "USD" }));
    expect(readFileSync(join(r.dir, "EVENTO.md"), "utf8")).toContain('moneda_local: "USD"');
  });
  it("still works without a country when a currency is given", () => {
    const r = stampEvent(base({ country: undefined, currency: "COP" }));
    const evento = readFileSync(join(r.dir, "EVENTO.md"), "utf8");
    expect(evento).toMatch(/^pais:\s*$/m);
  });
  it("fails before touching the disk without currency or country, or with an unknown country", () => {
    expect(() => stampEvent(base({ country: undefined }))).toThrow(/Falta la moneda/);
    expect(() => stampEvent(base({ country: "zz" }))).toThrow(/No existe la región/);
  });
});

describe("siguiente", () => {
  it("lists the required questions that already apply and keeps later ones aside", () => {
    const r = stampEvent(base());
    // T-47: núcleo and finanzas apply; adquisición starts at T-35.
    const s = buildSiguiente(root, r.id, "2027-02-01");
    const ids = s.faltanObligatorias.map((q) => q.id);
    expect(ids).toEqual(expect.arrayContaining(["N08", "N10", "F01", "F03"]));
    expect(ids).not.toContain("N01");
    expect(ids).not.toContain("A01");
    expect(s.masAdelante.map((q) => q.id)).toContain("A01");
    expect(s.diasAlEvento).toBe(daysBetween("2027-02-01", "2027-03-20"));
    expect(renderSiguiente(s)).toContain("Más adelante");
    const all = buildSiguiente(root, r.id, "2027-02-01", undefined, { todas: true });
    expect(all.faltanObligatorias.map((q) => q.id)).toContain("A01");
    expect(all.masAdelante).toEqual([]);
  });

  it("drops a question once its destination is filled", () => {
    const r = stampEvent(base());
    const f = join(r.dir, "EVENTO.md");
    writeFileSync(
      f,
      readFileSync(f, "utf8")
        .replace("meta_asistentes:", "meta_asistentes: 40")
        .replace("| Giro de la edición | por confirmar", "| Giro de la edición | Primera edición en la ciudad"),
    );
    mkdirSync(join(r.dir, "00_alta", "output"), { recursive: true });
    writeFileSync(join(r.dir, "00_alta", "output", "roles.md"), "| Rol | Persona |\n|---|---|\n| mc | Ana |\n");
    const ids = buildSiguiente(root, r.id, "2027-02-20").faltanObligatorias.map((q) => q.id);
    expect(ids).not.toContain("N08");
    expect(ids).not.toContain("N10");
    expect(ids).not.toContain("A01");
    expect(ids).toContain("A02");
  });

  it("lists overdue and near tasks by role, skips done ones, and honors --rol", () => {
    const r = stampEvent(base());
    const f = join(r.dir, "tareas-del-evento.md");
    writeFileSync(f, markTask(readFileSync(f, "utf8"), "T001", "hecha"));
    const s = buildSiguiente(root, r.id, "2027-02-20");
    expect(s.tareas.some((t) => t.id === "T001")).toBe(false);
    expect(s.tareas.some((t) => t.vencida)).toBe(true);
    expect(s.tareas.every((t) => daysBetween("2027-02-20", t.fecha) <= 14)).toBe(true);
    const only = buildSiguiente(root, r.id, "2027-02-20", "partnerships");
    expect(only.tareas.length).toBeGreaterThan(0);
    expect(only.tareas.every((t) => t.rol === "partnerships")).toBe(true);
    expect(renderSiguiente(s)).toContain("Respuestas que faltan");
  });

  it("fails on an event that does not exist", () => {
    expect(() => buildSiguiente(root, "2027-01-01-XXX", "2027-01-01")).toThrow(/No existe el evento/);
  });

  it("never reads private/", () => {
    const r = stampEvent(base());
    mkdirSync(join(r.dir, "01_presupuesto", "private"), { recursive: true });
    writeFileSync(join(r.dir, "01_presupuesto", "private", "presupuesto.md"), "Venue: $9,999 MXN");
    const out = renderSiguiente(buildSiguiente(root, r.id, "2027-01-01"));
    expect(out).not.toContain("9,999");
  });
});

describe("check: bank, regions and event answers", () => {
  it("passes on the real repo", () => {
    expect(runChecks(REAL).filter((i) => i.level === "error")).toEqual([]);
  });
  it("flags a destination that the event sheet does not have", () => {
    const f = join(root, "_playbook", "pilares", "adquisicion", "preguntas.md");
    writeFileSync(f, readFileSync(f, "utf8").replace("tabla:Horario", "tabla:Hora de apertura"));
    expect(runChecks(root).some((i) => i.level === "error" && i.message.includes('"Hora de apertura"'))).toBe(true);
  });
  it("flags a repeated question ID and a bad region", () => {
    const f = join(root, "_playbook", "pilares", "finanzas", "preguntas.md");
    writeFileSync(f, readFileSync(f, "utf8").replace("| F02 |", "| F01 |"));
    expect(runChecks(root).some((i) => i.message.includes("ID de pregunta repetido: F01"))).toBe(true);
    const mx = join(root, "_playbook", "regiones", "mx.md");
    writeFileSync(mx, readFileSync(mx, "utf8").replace("moneda: MXN", "moneda: XXX"));
    expect(runChecks(root).some((i) => i.message.includes("moneda no soportada: XXX"))).toBe(true);
  });
  it("warns about an amount in respuestas.md", () => {
    const r = stampEvent(base());
    const f = join(r.dir, "respuestas.md");
    writeFileSync(f, readFileSync(f, "utf8") + "| F03 | $12,000 MXN | 2027-01-01 | Ana |\n");
    expect(runChecks(root).some((i) => i.level === "warn" && i.message.includes("monto"))).toBe(true);
  });
});
