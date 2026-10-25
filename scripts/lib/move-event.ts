import {
  existsSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import { addDays, daysBetween, isIsoDate, today as todayIso } from "./dates";
import { parseFrontmatter } from "./frontmatter";
import { loadAllTasks } from "./tasks";

export interface MoveOptions {
  root: string;
  /** Current event id, e.g. 2026-11-28-SLP. */
  id: string;
  /** New date, ISO. */
  date: string;
  /** Only report, write nothing. */
  dryRun?: boolean;
  today?: string;
}

export interface MoveReport {
  oldId: string;
  newId: string;
  /** Days between the old and the new date (positive = later). */
  delta: number;
  weekday: string;
  /** Open tasks whose date followed the template and were recalculated. */
  recalculated: string[];
  /** Open tasks with a hand-edited date: shifted by `delta` and flagged for review. */
  shifted: string[];
  /** Open tasks that end up before today. */
  overdue: string[];
  /** Files inside the event that still mention the old date. */
  datesToReview: string[];
  /** Files outside the event that mention the old id. */
  outsideMentions: string[];
}

/** An open task row; tolerant of cells a formatter padded with spaces. */
const TASK_ROW =
  /^(\|\s*\[[ ~]\]\s*\|\s*(?:T\d{3}|[A-Z]+-\d{3})\s*\|.*?\|\s*)(\d{4}-\d{2}-\d{2})(\s*\|[^|]*\|[^|]*\|.*)$/;
const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
  "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const WEEKDAYS = [
  "domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado",
];

const weekdayOf = (iso: string) =>
  WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()] as string;

/** "28 de noviembre" for an ISO date; used to find dates written in prose. */
function spanishDayMonth(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(d)} de ${MONTHS[Number(m) - 1]}`;
}

function walkMd(dir: string, skip: Set<string>, acc: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!skip.has(e.name)) walkMd(join(dir, e.name), skip, acc);
    } else if (e.name.endsWith(".md")) acc.push(join(dir, e.name));
  }
  return acc;
}

/**
 * Moves an event to a new date: renames its folder, rewrites the id and date in its files
 * and recalculates the open task dates. Dates a person typed by hand are shifted and flagged,
 * and prose that mentions the old date is listed, never edited.
 */
export function moveEvent(o: MoveOptions): MoveReport {
  if (!isIsoDate(o.date)) throw new Error(`Fecha inválida: ${o.date}`);
  const dir = join(o.root, "eventos", o.id);
  if (!existsSync(join(dir, "EVENTO.md")))
    throw new Error(`No existe el evento: ${o.id}`);

  const evento = readFileSync(join(dir, "EVENTO.md"), "utf8");
  const fm = parseFrontmatter(evento) ?? {};
  const oldDate = String(fm.fecha ?? "");
  const code = String(fm.codigo ?? "");
  if (!isIsoDate(oldDate) || !code)
    throw new Error("EVENTO.md no tiene fecha y codigo en el encabezado");
  if (fm.estado === "done" || fm.estado === "cancelled")
    throw new Error(`El evento está ${fm.estado}: no se mueve`);
  if (oldDate === o.date) throw new Error("La fecha nueva es igual a la actual");

  const newId = `${o.date}-${code}`;
  const newDir = join(o.root, "eventos", newId);
  if (existsSync(newDir)) throw new Error(`Ya existe el evento: ${newId}`);

  const today = o.today ?? todayIso();
  const delta = daysBetween(oldDate, o.date);
  const days = new Map(
    loadAllTasks(join(o.root, "_playbook")).map((t) => [t.id, t.days]),
  );

  const report: MoveReport = {
    oldId: o.id,
    newId,
    delta,
    weekday: weekdayOf(o.date),
    recalculated: [],
    shifted: [],
    overdue: [],
    datesToReview: [],
    outsideMentions: [],
  };

  // Task rows: only open ones move; done and not-applicable keep their history.
  const tasksFile = join(dir, "tareas-del-evento.md");
  let tasks = existsSync(tasksFile) ? readFileSync(tasksFile, "utf8") : "";
  tasks = tasks
    .split("\n")
    .map((line) => {
      const m = TASK_ROW.exec(line);
      if (!m) return line;
      const id = /\|\s*(T\d{3}|[A-Z]+-\d{3})\s*\|/.exec(line)?.[1] ?? "";
      const due = m[2] as string;
      const offset = days.get(id);
      let next: string;
      let note = "";
      if (offset !== undefined && offset !== null && due === addDays(oldDate, offset)) {
        next = addDays(o.date, offset);
        report.recalculated.push(id);
      } else {
        next = addDays(due, delta);
        report.shifted.push(id);
        note = "fecha ajustada al mover el evento: revisar";
      }
      if (next < today) report.overdue.push(id);
      const tail = note
        ? (m[3] as string).replace(/\|\s*([^|]*?)\s*\|\s*$/, (_a, prev: string) =>
            `| ${prev.trim() === "" ? note : `${prev.trim()} · ${note}`} |`)
        : (m[3] as string);
      return `${m[1]}${next}${tail}`;
    })
    .join("\n");

  // Files inside the event that still mention the old date, written either way.
  const prose = spanishDayMonth(oldDate);
  for (const f of walkMd(dir, new Set(["private"]))) {
    const text = readFileSync(f, "utf8");
    if (f === tasksFile || f.endsWith("EVENTO.md")) continue;
    // The id contains the date, so it must not count as a mention of the date itself.
    const bare = text.split(o.id).join("").split(`Fecha: ${oldDate}`).join("");
    if (bare.includes(oldDate) || bare.includes(prose))
      report.datesToReview.push(relative(dir, f));
  }

  for (const f of walkMd(o.root, new Set(["node_modules", ".git", "dist", "_private", "eventos"]))) {
    if (readFileSync(f, "utf8").includes(o.id))
      report.outsideMentions.push(relative(o.root, f));
  }

  if (o.dryRun) return report;

  // Write: rewrite id and date in the event's files, then rename the folder.
  writeFileSync(tasksFile, tasks);
  const note =
    `- ${today} · Fecha movida de ${oldDate} a ${o.date} con \`npm run mover-fecha\`: ` +
    `${report.recalculated.length} tareas recalculadas, ${report.shifted.length} ajustadas para revisar.`;
  for (const f of walkMd(dir, new Set(["private"]))) {
    let text = readFileSync(f, "utf8");
    text = text.split(o.id).join(newId);
    if (f.endsWith("EVENTO.md")) {
      text = text
        .replace(/^fecha: .*$/m, `fecha: ${o.date}`)
        .replace(/^(# .*? · )\d{4}-\d{2}-\d{2}$/m, `$1${o.date}`);
      text = `${text.replace(/\n*$/, "")}\n${note}\n`;
    }
    if (f.endsWith("CLAUDE.md")) text = text.split(`Fecha: ${oldDate}`).join(`Fecha: ${o.date}`);
    writeFileSync(f, text);
  }
  renameSync(dir, newDir);
  if (!statSync(newDir).isDirectory()) throw new Error("No se pudo renombrar la carpeta");
  return report;
}

export function renderMove(r: MoveReport, dryRun: boolean): string {
  const lines = [
    `${dryRun ? "Simulación: " : ""}${r.oldId} → ${r.newId} (${r.delta >= 0 ? "+" : ""}${r.delta} días; cae en ${r.weekday})`,
    `Tareas recalculadas desde la plantilla: ${r.recalculated.length}`,
    `Tareas con fecha ajustada a mano, a revisar: ${r.shifted.length}${r.shifted.length ? ` (${r.shifted.join(", ")})` : ""}`,
    `Tareas abiertas que quedan vencidas: ${r.overdue.length}${r.overdue.length ? ` (${r.overdue.join(", ")})` : ""}`,
  ];
  if (r.datesToReview.length)
    lines.push("", "Archivos que aún mencionan la fecha anterior (revisa y corrige a mano):", ...compact(r.datesToReview));
  if (r.outsideMentions.length)
    lines.push("", `Archivos fuera del evento que mencionan ${r.oldId}:`, ...r.outsideMentions.map((f) => `  ${f}`));
  lines.push("", "Los archivos de private/ viajan con la carpeta pero no se editan: revisa sus fechas.");
  return lines.join("\n");
}

/** Lists files, or one line per folder when there are many. */
function compact(files: string[]): string[] {
  if (files.length <= 10) return files.map((f) => `  ${f}`);
  const byDir = new Map<string, number>();
  for (const f of files) {
    const dir = f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : ".";
    byDir.set(dir, (byDir.get(dir) ?? 0) + 1);
  }
  return [...byDir].map(([d, n]) => `  ${d}/ (${n} archivo${n === 1 ? "" : "s"})`);
}
