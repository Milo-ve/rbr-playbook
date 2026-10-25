import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { addDays } from "../lib/dates";
import { runChecks } from "../lib/check";
import { markTask } from "../lib/mark";
import { moveEvent, renderMove } from "../lib/move-event";
import { stampEvent } from "../lib/stamp";

const REAL = resolve(__dirname, "..", "..");
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "rbr-move-"));
  cpSync(join(REAL, "_playbook"), join(root, "_playbook"), { recursive: true });
  cpSync(join(REAL, "_templates"), join(root, "_templates"), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const make = () =>
  stampEvent({
    root, city: "Ciudad Prueba", code: "PRU", date: "2027-03-20", country: "mx",
    newCity: true, model: "estandar", today: "2027-01-01",
  });
const row = (text: string, id: string) =>
  text.split("\n").find((l) => l.includes(`| ${id} |`)) ?? "";

describe("moveEvent", () => {
  it("renames the folder, rewrites id and date, and recalculates open tasks", () => {
    const r = make();
    const f = join(r.dir, "tareas-del-evento.md");
    writeFileSync(f, markTask(readFileSync(f, "utf8"), "T001", "hecha"));
    const rep = moveEvent({ root, id: r.id, date: "2027-04-17", today: "2027-01-01" });

    expect(rep.newId).toBe("2027-04-17-PRU");
    expect(rep.delta).toBe(28);
    expect(existsSync(join(root, "eventos", r.id))).toBe(false);
    const dir = join(root, "eventos", rep.newId);
    const evento = readFileSync(join(dir, "EVENTO.md"), "utf8");
    expect(evento).toContain('id: "2027-04-17-PRU"');
    expect(evento).toContain("fecha: 2027-04-17");
    expect(evento).toContain("Ciudad Prueba · 2027-04-17");
    expect(evento).toContain("Fecha movida de 2027-03-20 a 2027-04-17");
    expect(readFileSync(join(dir, "respuestas.md"), "utf8")).toContain('evento: "2027-04-17-PRU"');

    const tasks = readFileSync(join(dir, "tareas-del-evento.md"), "utf8");
    expect(tasks).toContain('evento: "2027-04-17-PRU"');
    // T001 is done: keeps its history. T017 (-35) follows the template.
    expect(row(tasks, "T001")).toContain(addDays("2027-03-20", -56));
    expect(row(tasks, "T017")).toContain(addDays("2027-04-17", -35));
    expect(rep.recalculated).toContain("T017");
    expect(rep.recalculated).not.toContain("T001");
    expect(rep.shifted).toEqual([]);
  });

  it("shifts a hand-edited date by the same days and flags it", () => {
    const r = make();
    const f = join(r.dir, "tareas-del-evento.md");
    const original = readFileSync(f, "utf8");
    const t017 = row(original, "T017");
    const edited = t017.replace(addDays("2027-03-20", -35), "2027-02-20");
    writeFileSync(f, original.replace(t017, edited));
    const rep = moveEvent({ root, id: r.id, date: "2027-04-17", today: "2027-01-01" });
    expect(rep.shifted).toEqual(["T017"]);
    const tasks = readFileSync(join(root, "eventos", rep.newId, "tareas-del-evento.md"), "utf8");
    expect(row(tasks, "T017")).toContain("2027-03-20");
    expect(row(tasks, "T017")).toContain("fecha ajustada al mover el evento: revisar");
  });

  it("moving earlier reports tasks that end up overdue", () => {
    const r = make();
    const rep = moveEvent({ root, id: r.id, date: "2027-02-06", today: "2027-01-15" });
    expect(rep.delta).toBe(-42);
    expect(rep.overdue.length).toBeGreaterThan(0);
    expect(renderMove(rep, false)).toContain("vencidas");
  });

  it("lists prose and outside mentions without editing them", () => {
    const r = make();
    mkdirSync(join(r.dir, "02_adquisicion", "output"), { recursive: true });
    writeFileSync(join(r.dir, "02_adquisicion", "output", "materiales.md"), "Nos vemos el 20 de marzo.");
    writeFileSync(join(root, "README.md"), `Ejemplo: ${r.id}`);
    const rep = moveEvent({ root, id: r.id, date: "2027-04-17", today: "2027-01-01" });
    expect(rep.datesToReview).toContain(join("02_adquisicion", "output", "materiales.md"));
    expect(rep.outsideMentions).toContain("README.md");
    expect(readFileSync(join(root, "eventos", rep.newId, "02_adquisicion", "output", "materiales.md"), "utf8")).toContain("20 de marzo");
  });

  it("a dry run writes nothing", () => {
    const r = make();
    const before = readFileSync(join(r.dir, "tareas-del-evento.md"), "utf8");
    const rep = moveEvent({ root, id: r.id, date: "2027-04-17", dryRun: true, today: "2027-01-01" });
    expect(rep.recalculated.length).toBeGreaterThan(0);
    expect(existsSync(r.dir)).toBe(true);
    expect(readFileSync(join(r.dir, "tareas-del-evento.md"), "utf8")).toBe(before);
  });

  it("refuses bad input, a taken id and closed events", () => {
    const r = make();
    expect(() => moveEvent({ root, id: r.id, date: "2027-02-30" })).toThrow(/inválida/);
    expect(() => moveEvent({ root, id: r.id, date: "2027-03-20" })).toThrow(/igual/);
    expect(() => moveEvent({ root, id: "1999-01-01-XXX", date: "2027-04-17" })).toThrow(/No existe/);
    stampEvent({ root, city: "Otra", code: "PRU", date: "2027-04-17", country: "mx", newCity: false, model: "estandar", today: "2027-01-01" });
    expect(() => moveEvent({ root, id: r.id, date: "2027-04-17" })).toThrow(/Ya existe/);
    const f = join(root, "eventos", r.id, "EVENTO.md");
    writeFileSync(f, readFileSync(f, "utf8").replace("estado: tentative", "estado: done"));
    expect(() => moveEvent({ root, id: r.id, date: "2027-05-01" })).toThrow(/done/);
  });

  it("leaves the repository passing check", () => {
    const r = make();
    moveEvent({ root, id: r.id, date: "2027-04-17", today: "2027-01-01" });
    expect(runChecks(root).filter((i) => i.level === "error")).toEqual([]);
  });
});
