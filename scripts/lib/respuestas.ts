import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseFrontmatter } from "./frontmatter";
import { findTable, parseTables } from "./md-table";

export type Destino =
  | { kind: "stamp" }
  | { kind: "ficha"; key: string }
  | { kind: "tabla"; campo: string }
  | { kind: "respuesta" }
  | { kind: "privado" }
  | { kind: "salida"; path: string };

export interface Pregunta {
  id: string;
  pilar: string;
  texto: string;
  paraQue: string;
  obligatoria: boolean;
  destino: Destino;
  /** Days relative to the event from which the question applies (-35 = 35 days before). null = always. */
  desde: number | null;
}

/** Context needed to decide whether a question has been answered for one event. */
export interface EventContext {
  /** Text of the event's EVENTO.md. */
  evento: string;
  /** Text of respuestas.md, or null when the event has none yet. */
  respuestas: string | null;
  /** True when the file (relative to the event folder) exists and is not empty. */
  hasFile: (path: string) => boolean;
}

const PLACEHOLDER = /^(por confirmar|\()/i;

export function parseDestino(raw: string): Destino {
  const text = raw.trim();
  if (text === "stamp") return { kind: "stamp" };
  if (text === "respuesta") return { kind: "respuesta" };
  if (text === "privado") return { kind: "privado" };
  const m = /^(ficha|tabla|salida):(.+)$/.exec(text);
  if (m) {
    const arg = (m[2] as string).trim();
    if (m[1] === "ficha") return { kind: "ficha", key: arg };
    if (m[1] === "tabla") return { kind: "tabla", campo: arg };
    return { kind: "salida", path: arg };
  }
  throw new Error(`Destino desconocido: "${raw}"`);
}

/** Reads the question table of one pilar. Throws on a row that cannot be understood. */
export function parsePreguntas(markdown: string, pilar: string): Pregunta[] {
  const table = findTable(
    parseTables(markdown),
    "ID",
    "Pregunta",
    "Obligatoria",
    "Destino",
  );
  if (!table) throw new Error(`${pilar}: no hay tabla de preguntas`);
  return table.rows.map((r) => {
    const id = r["ID"] ?? "";
    if (!/^[A-Z]\d{2}$/.test(id))
      throw new Error(`${pilar}: ID inválido "${id}"`);
    const obl = r["Obligatoria"] ?? "";
    if (obl !== "sí" && obl !== "no")
      throw new Error(`${pilar} ${id}: Obligatoria debe ser sí o no`);
    const rawDesde = (r["Desde"] ?? "").trim();
    if (rawDesde !== "" && !/^[-+]?\d+$/.test(rawDesde))
      throw new Error(`${pilar} ${id}: Desde debe ser un número de días`);
    try {
      return {
        id,
        desde: rawDesde === "" ? null : Number(rawDesde),
        pilar,
        texto: r["Pregunta"] ?? "",
        paraQue: r["Para qué"] ?? "",
        obligatoria: obl === "sí",
        destino: parseDestino(r["Destino"] ?? ""),
      };
    } catch (e) {
      throw new Error(`${pilar} ${id}: ${(e as Error).message}`);
    }
  });
}

/** Every question of every pilar, ordered by pilar folder and then by ID. */
export function loadPreguntas(playbookDir: string): Pregunta[] {
  const base = join(playbookDir, "pilares");
  if (!existsSync(base)) return [];
  const out: Pregunta[] = [];
  for (const pilar of readdirSync(base).sort()) {
    const file = join(base, pilar, "preguntas.md");
    if (!existsSync(file)) continue;
    out.push(...parsePreguntas(readFileSync(file, "utf8"), pilar));
  }
  return out;
}

/** The answer written for each question ID; a later row replaces an earlier one. */
export function readLedger(markdown: string | null): Map<string, string> {
  const out = new Map<string, string>();
  if (!markdown) return out;
  const table = findTable(parseTables(markdown), "ID", "Respuesta");
  for (const r of table?.rows ?? []) {
    if (r["ID"]) out.set(r["ID"], r["Respuesta"] ?? "");
  }
  return out;
}

export function isAnswered(q: Pregunta, ctx: EventContext): boolean {
  const d = q.destino;
  switch (d.kind) {
    case "stamp":
      return true;
    case "ficha": {
      const v = parseFrontmatter(ctx.evento)?.[d.key];
      return v !== undefined && v !== null && v !== "";
    }
    case "tabla": {
      const table = findTable(parseTables(ctx.evento), "Campo", "Valor");
      const row = table?.rows.find((r) => r["Campo"] === d.campo);
      const v = (row?.["Valor"] ?? "").trim();
      return v !== "" && !PLACEHOLDER.test(v);
    }
    case "respuesta": {
      const v = (readLedger(ctx.respuestas).get(q.id) ?? "").trim();
      return v !== "" && !PLACEHOLDER.test(v);
    }
    case "privado":
      return /^en private\//i.test(
        (readLedger(ctx.respuestas).get(q.id) ?? "").trim(),
      );
    case "salida":
      return ctx.hasFile(d.path);
  }
}

export function pendientes(
  preguntas: Pregunta[],
  ctx: EventContext,
): Pregunta[] {
  return preguntas.filter((q) => !isAnswered(q, ctx));
}

export function loadEventContext(eventDir: string): EventContext {
  const read = (f: string) =>
    existsSync(join(eventDir, f)) ? readFileSync(join(eventDir, f), "utf8") : null;
  return {
    evento: read("EVENTO.md") ?? "",
    respuestas: read("respuestas.md"),
    hasFile: (p) => {
      const full = join(eventDir, p);
      return existsSync(full) && statSync(full).isFile() && statSync(full).size > 0;
    },
  };
}
