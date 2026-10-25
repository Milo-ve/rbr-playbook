import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { daysBetween } from "./dates";
import { parseFrontmatter } from "./frontmatter";
import { MARKS } from "./mark";
import { findTable, parseTables } from "./md-table";
import {
  loadEventContext,
  loadPreguntas,
  pendientes,
  type Pregunta,
} from "./respuestas";

export interface OpenTask {
  id: string;
  tarea: string;
  fecha: string;
  rol: string;
  estado: "pendiente" | "en-curso";
  vencida: boolean;
}

export interface Siguiente {
  evento: string;
  ciudad: string;
  fecha: string;
  diasAlEvento: number;
  faltanObligatorias: Pregunta[];
  faltanOpcionales: Pregunta[];
  /** Unanswered questions whose stage has not started yet. */
  masAdelante: Pregunta[];
  tareas: OpenTask[];
}

/** Days ahead that count as "coming up" when listing the next tasks. */
export const HORIZON_DAYS = 14;

/** Tasks listed per role unless the caller asks for all of them. */
export const TASKS_PER_ROLE = 6;

const markToState = Object.fromEntries(
  Object.entries(MARKS).map(([k, v]) => [v, k]),
) as Record<string, string>;

/**
 * What an event still needs: unanswered questions and the open tasks that are overdue
 * or due within `HORIZON_DAYS`. Reads only tracked event files; `private/` is never opened.
 */
export function buildSiguiente(
  root: string,
  eventId: string,
  today: string,
  role?: string,
  opts: { todas?: boolean } = {},
): Siguiente {
  const dir = join(root, "eventos", eventId);
  if (!existsSync(join(dir, "EVENTO.md")))
    throw new Error(`No existe el evento: ${eventId}`);

  const ctx = loadEventContext(dir);
  const fm = parseFrontmatter(ctx.evento) ?? {};
  const fecha = String(fm.fecha ?? "");
  const daysLeft = fecha ? daysBetween(today, fecha) : 0;
  const all = pendientes(loadPreguntas(join(root, "_playbook")), ctx);
  // A question applies once the event is within `desde` days: -35 means from T-35 on.
  const due = (q: Pregunta) => opts.todas || q.desde === null || -daysLeft >= q.desde;
  const missing = all.filter(due);

  const tareasFile = join(dir, "tareas-del-evento.md");
  const table = existsSync(tareasFile)
    ? findTable(
        parseTables(readFileSync(tareasFile, "utf8")),
        "Hecho",
        "ID",
        "Tarea",
      )
    : undefined;
  const tareas: OpenTask[] = [];
  for (const r of table?.rows ?? []) {
    const estado = markToState[r["Hecho"] ?? ""];
    if (estado !== "pendiente" && estado !== "en-curso") continue;
    const due = r["Fecha"] ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) continue;
    const rol = r["Rol"] ?? "";
    if (role && rol !== role) continue;
    const days = daysBetween(today, due);
    if (days > HORIZON_DAYS) continue;
    tareas.push({
      id: r["ID"] ?? "",
      tarea: r["Tarea"] ?? "",
      fecha: due,
      rol,
      estado,
      vencida: days < 0,
    });
  }
  tareas.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));

  return {
    evento: eventId,
    ciudad: String(fm.ciudad ?? ""),
    fecha,
    diasAlEvento: daysLeft,
    faltanObligatorias: missing.filter((q) => q.obligatoria),
    faltanOpcionales: missing.filter((q) => !q.obligatoria),
    masAdelante: all.filter((q) => !due(q)),
    tareas,
  };
}

function byPilar(qs: Pregunta[]): Map<string, Pregunta[]> {
  const out = new Map<string, Pregunta[]>();
  for (const q of qs) out.set(q.pilar, [...(out.get(q.pilar) ?? []), q]);
  return out;
}

export function renderSiguiente(
  s: Siguiente,
  opts: { all?: boolean } = {},
): string {
  const lines: string[] = [];
  const when =
    s.diasAlEvento >= 0
      ? `faltan ${s.diasAlEvento} días`
      : `pasó hace ${-s.diasAlEvento} días`;
  lines.push(`${s.evento} · ${s.ciudad} · ${s.fecha} (${when})`, "");

  lines.push("Respuestas que faltan (obligatorias)");
  if (s.faltanObligatorias.length === 0) lines.push("  Ninguna.");
  for (const [pilar, qs] of byPilar(s.faltanObligatorias)) {
    lines.push(`  ${pilar}`);
    for (const q of qs) lines.push(`    ${q.id}  ${q.texto}`);
  }
  if (s.faltanOpcionales.length > 0) {
    lines.push("", "Opcionales que mejoran el resultado");
    for (const [pilar, qs] of byPilar(s.faltanOpcionales)) {
      lines.push(`  ${pilar}`);
      for (const q of qs) lines.push(`    ${q.id}  ${q.texto}`);
    }
  }

  if (s.masAdelante.length > 0) {
    const first = s.masAdelante.map((q) => q.desde ?? 0).sort((a, b) => b - a)[0];
    lines.push(
      "",
      `Más adelante: ${s.masAdelante.length} preguntas (la próxima, desde T${first}). Para verlas: npm run siguiente -- --evento ${s.evento} --todas`,
    );
  }

  lines.push("", `Tareas vencidas o con fecha en los próximos ${HORIZON_DAYS} días`);
  if (s.tareas.length === 0) lines.push("  Ninguna.");
  const roles = [...new Set(s.tareas.map((t) => t.rol))].sort();
  for (const rol of roles) {
    lines.push(`  ${rol}`);
    const mine = s.tareas.filter((x) => x.rol === rol);
    const shown = opts.all ? mine : mine.slice(0, TASKS_PER_ROLE);
    for (const t of shown) {
      const flag = t.vencida ? "VENCIDA " : "";
      const wip = t.estado === "en-curso" ? " [en curso]" : "";
      lines.push(`    ${t.id}  ${t.fecha}  ${flag}${t.tarea}${wip}`);
    }
    if (shown.length < mine.length)
      lines.push(
        `    … y ${mine.length - shown.length} más: npm run siguiente -- --evento ${s.evento} --rol ${rol}`,
      );
  }
  return lines.join("\n");
}
