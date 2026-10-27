import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { hasMoneyAmount } from "./check";
import { parseFrontmatter } from "./frontmatter";
import { findBundleLeaks } from "./skill-pack";
import { EMAIL, PHONE } from "./site";

/**
 * Content package for the remote connector: a sanitized copy of what the MCP server may
 * serve, plus a manifest. The server reads only this folder, never the repository, so what
 * is not in the package cannot be reached by any request.
 */

export const PACKAGE_SCHEMA = 1;

export const EVENT_ID = /^\d{4}-\d{2}-\d{2}-[A-Z]{2,4}$/;

/** Who may read a document: any signed-in user (method) or only people granted the event. */
export type Audiencia = "metodo" | "evento";

export interface DocInfo {
  /** Repository-relative path. It is the document id; it is never turned into a URL. */
  id: string;
  audiencia: Audiencia;
  evento?: string;
  pilar?: string;
  etapa?: string;
  titulo: string;
}

export interface ManifestDoc extends DocInfo {
  bytes: number;
  sha256: string;
}

export interface Manifest {
  schema: number;
  version: string;
  revision: string;
  origen: "git" | "worktree";
  generado: string;
  docs: ManifestDoc[];
  eventos: string[];
}

const BLOCKED_SEGMENTS = new Set([
  "private",
  "_private",
  "inbox",
  "node_modules",
  ".git",
  "dist",
  "_archive",
]);

const EVENT_FILES = new Set([
  "EVENTO.md",
  "CLAUDE.md",
  "respuestas.md",
  "dudas.md",
  "tareas-del-evento.md",
  "ENTREGA-DRIVE.md",
  "GUIA-EQUIPO.md",
]);

const STAGE = /^\d{2}_[a-z-]+$/;

/** Pilar that each stage belongs to, as the event CLAUDE.md lists them. */
export const STAGE_PILAR: Record<string, string> = {
  "00_alta": "nucleo",
  "01_presupuesto": "finanzas",
  "02_adquisicion": "adquisicion",
  "03_sponsors": "sponsors",
  "04_operaciones": "operaciones",
  "05_dia-del-evento": "operaciones",
  "06_cierre": "participantes",
};

/**
 * The allow-list. Returns where a repository file belongs, or null when it must not be
 * distributed. Anything not named here (root notes, scripts, templates, assets, plans) is out.
 */
export function classify(path: string): Omit<DocInfo, "titulo"> | null {
  const parts = path.split("/");
  if (parts.some((p) => BLOCKED_SEGMENTS.has(p))) return null;
  if (!path.endsWith(".md") || path.endsWith(".private.md")) return null;

  if (parts[0] === "_playbook" && parts.length >= 2) {
    const pilar = parts[1] === "pilares" ? parts[2] : undefined;
    return { id: path, audiencia: "metodo", ...(pilar ? { pilar } : {}) };
  }

  if (parts[0] === "eventos" && EVENT_ID.test(parts[1] ?? "")) {
    const evento = parts[1] as string;
    const rest = parts.slice(2);
    if (rest.length === 1 && EVENT_FILES.has(rest[0] as string))
      return { id: path, audiencia: "evento", evento };
    const etapa = rest[0] ?? "";
    if (STAGE.test(etapa) && STAGE_PILAR[etapa]) {
      const pilar = STAGE_PILAR[etapa];
      const isContract = rest.length === 2 && rest[1] === "CONTEXT.md";
      if (isContract || (rest[1] === "output" && rest.length >= 3))
        return { id: path, audiencia: "evento", evento, pilar, etapa };
    }
  }
  return null;
}

/** Where the package takes files from. */
export interface FileSource {
  origen: "git" | "worktree";
  revision: string;
  list(): string[];
  read(path: string): string;
}

/** Files committed at `rev`: what GitHub holds, not what happens to be on this disk. */
export function gitSource(root: string, rev = "HEAD"): FileSource {
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
  const sha = git("rev-parse", "--verify", `${rev}^{commit}`).trim();
  return {
    origen: "git",
    revision: sha,
    list: () =>
      git("ls-tree", "-r", "--name-only", "-z", sha)
        .split("\0")
        .filter(Boolean),
    read: (path) => git("show", `${sha}:${path}`),
  };
}

/** The working tree, for trying the package before committing. Never for publishing. */
export function worktreeSource(root: string): FileSource {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (BLOCKED_SEGMENTS.has(e.name)) continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else out.push(relative(root, full).split("\\").join("/"));
    }
  };
  walk(root);
  return {
    origen: "worktree",
    revision: "worktree",
    list: () => out,
    read: (path) => readFileSync(join(root, path), "utf8"),
  };
}

export function titleOf(text: string, fallback: string): string {
  const fm = parseFrontmatter(text);
  if (typeof fm?.titulo === "string" && fm.titulo !== "") return fm.titulo;
  const h1 = /^#\s+(.+)$/m.exec(
    text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, ""),
  );
  return h1?.[1]?.trim() ?? fallback;
}

/** Method files where amounts are the content (see skill-pack). */
const AMOUNT_EVENT_DIRS =
  /^eventos\/[^/]+\/(03_sponsors|01_presupuesto)\/output\/|^eventos\/[^/]+\/(respuestas|dudas)\.md$/;

/**
 * Problems that must stop a package: contact data anywhere, and money amounts where the
 * rules keep them out of git. Same rules as `npm run check` and the skill pack, but here
 * they are errors, because the package leaves the repository.
 */
export function findPackageLeaks(files: Map<string, string>): string[] {
  const method = new Map(
    [...files].filter(([p]) => p.startsWith("_playbook/")),
  );
  const leaks = findBundleLeaks(method);
  for (const [path, text] of files) {
    if (method.has(path)) continue;
    const clean = text.replace(/\d{4}-\d{2}-\d{2}/g, "");
    if (EMAIL.test(clean)) leaks.push(`${path}: parece un correo`);
    if (PHONE.test(clean)) leaks.push(`${path}: parece un teléfono`);
    if (AMOUNT_EVENT_DIRS.test(path) && hasMoneyAmount(text))
      leaks.push(`${path}: parece un monto (los montos van en private/)`);
  }
  return leaks;
}

const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");

export interface BuildResult {
  manifest: Manifest;
  files: Map<string, string>;
  /** Files that were in the repository and were left out, with the reason. */
  omitidos: number;
}

/** Selects, reads and validates the package content. Throws when anything leaks. */
export function collectPackage(
  source: FileSource,
  now = new Date(),
): BuildResult {
  const files = new Map<string, string>();
  const docs: ManifestDoc[] = [];
  let omitidos = 0;
  for (const path of source.list().sort()) {
    const info = classify(path);
    if (!info) {
      omitidos += 1;
      continue;
    }
    const text = source.read(path);
    files.set(path, text);
    docs.push({
      ...info,
      titulo: titleOf(text, path),
      bytes: Buffer.byteLength(text),
      sha256: sha256(text),
    });
  }

  const leaks = findPackageLeaks(files);
  if (leaks.length > 0)
    throw new Error(
      `Datos que no deben distribuirse:\n  ${leaks.join("\n  ")}`,
    );

  const eventos = [
    ...new Set(docs.flatMap((d) => (d.evento ? [d.evento] : []))),
  ].sort();
  for (const id of eventos) {
    if (!files.has(`eventos/${id}/EVENTO.md`))
      throw new Error(`El evento ${id} no tiene EVENTO.md`);
  }
  if (!docs.some((d) => d.audiencia === "metodo"))
    throw new Error("El paquete no tiene método");

  const digest = sha256(
    docs.map((d) => `${d.id}:${d.sha256}`).join("\n"),
  ).slice(0, 8);
  const rev =
    source.revision === "worktree" ? "worktree" : source.revision.slice(0, 7);
  return {
    manifest: {
      schema: PACKAGE_SCHEMA,
      version: `${rev}-${digest}`,
      revision: source.revision,
      origen: source.origen,
      generado: now.toISOString(),
      docs,
      eventos,
    },
    files,
    omitidos,
  };
}

/**
 * Writes the package to `outDir`. It is built next to it and swapped in at the end, so a
 * failed build leaves the last valid package in place.
 */
export function writePackage(outDir: string, result: BuildResult): void {
  const tmp = `${outDir}.nuevo`;
  rmSync(tmp, { recursive: true, force: true });
  for (const [path, text] of result.files) {
    const target = join(tmp, "content", path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  writeFileSync(
    join(tmp, "manifest.json"),
    `${JSON.stringify(result.manifest, null, 2)}\n`,
  );
  rmSync(outDir, { recursive: true, force: true });
  renameSync(tmp, outDir);
}

export interface LoadedPackage {
  dir: string;
  /** Folder with the same layout as the repository, for the existing readers. */
  root: string;
  manifest: Manifest;
  docs: Map<string, { info: ManifestDoc; text: string }>;
}

/** Loads a package and checks every file against the manifest; refuses a tampered one. */
export function loadPackage(dir: string): LoadedPackage {
  const manifestFile = join(dir, "manifest.json");
  if (!existsSync(manifestFile))
    throw new Error(`No hay paquete en ${dir}. Corre: npm run mcp:paquete`);
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as Manifest;
  if (manifest.schema !== PACKAGE_SCHEMA)
    throw new Error(
      `Paquete de versión ${manifest.schema}; este servidor espera ${PACKAGE_SCHEMA}`,
    );
  const root = join(dir, "content");
  const docs = new Map<string, { info: ManifestDoc; text: string }>();
  for (const info of manifest.docs) {
    if (!classify(info.id))
      throw new Error(`El paquete incluye un archivo no permitido: ${info.id}`);
    const text = readFileSync(join(root, info.id), "utf8");
    if (sha256(text) !== info.sha256)
      throw new Error(`El archivo ${info.id} no coincide con el manifiesto`);
    docs.set(info.id, { info, text });
  }
  return { dir, root, manifest, docs };
}
