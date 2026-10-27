import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  classify,
  collectPackage,
  gitSource,
  loadPackage,
  worktreeSource,
  writePackage,
  type LoadedPackage,
} from "../lib/mcp-package";
import { createRbrServer } from "../lib/mcp-server";
import {
  ToolError,
  chunkDoc,
  localToday,
  rbrBuscar,
  rbrConsultarEvento,
  rbrGuiarProceso,
  rbrIniciar,
  rbrMateriales,
  rbrMisPendientes,
  searchChunks,
  type Context,
  type Principal,
} from "../lib/mcp-tools";

const REAL = resolve(__dirname, "..", "..");
const SLP = "2026-11-28-SLP";
const OTRO = "2026-12-05-BBB";
const NOW = new Date("2026-11-20T18:00:00Z");

const TASKS = (id: string) => `---
type: tareas-del-evento
evento: "${id}"
---

# Tareas

| Hecho | ID   | Tarea                        | Fecha      | Rol  | Pilar       | Nota |
| ----- | ---- | ---------------------------- | ---------- | ---- | ----------- | ---- |
| [ ]   | T001 | Confirmar los snacks         | 2026-11-18 | oos  | operaciones |      |
| [~]   | T002 | Ensayar el guion del MC      | 2026-11-25 | mc   | operaciones |      |
| [x]   | T003 | Reservar el venue            | 2026-11-01 | oos  | operaciones |      |
| [ ]   | T004 | Tarea lejana                 | 2027-03-01 | oos  | operaciones |      |
`;

const EVENTO = (id: string, ciudad: string, fecha: string) => `---
type: evento
id: "${id}"
ciudad: "${ciudad}"
fecha: ${fecha}
estado: confirmed
modelo: community-led
pais: mx
---

# ${ciudad}

| Campo | Valor |
| ----- | ----- |
| Venue | por confirmar |
`;

function fixture(root: string): void {
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put(
    "_playbook/shared/reglas-duras.md",
    "---\ntype: referencia\n---\n\n# Reglas duras\n\n1. Nada se envía ni se publica.\n",
  );
  put(
    "_playbook/pilares/operaciones/playbook.md",
    "---\ntype: playbook\npilar: operaciones\n---\n\n# Operaciones\n\n## Snacks\n\nPide los snacks una semana antes del evento.\n",
  );
  for (const [id, ciudad, fecha] of [
    [SLP, "San Luis Potosí", "2026-11-28"],
    [OTRO, "Bahía", "2026-12-05"],
  ] as const) {
    const b = `eventos/${id}`;
    put(`${b}/EVENTO.md`, EVENTO(id, ciudad, fecha));
    put(`${b}/tareas-del-evento.md`, TASKS(id));
    put(
      `${b}/respuestas.md`,
      "# Respuestas\n\n| ID | Respuesta |\n| -- | --------- |\n| N05 | por confirmar |\n",
    );
    put(
      `${b}/04_operaciones/CONTEXT.md`,
      "# 04\n\nOne job: resolver el catering.\n\n## Inputs\n\n- x\n\n## Outputs\n\n- proveedores.md → output/\n\n## Human check\n\nConfirma el menú con una persona.\n",
    );
    put(
      `${b}/04_operaciones/output/proveedores.md`,
      `# Proveedores\n\nCatering de ${ciudad}: jardín secreto.\n`,
    );
    put(
      `${b}/02_adquisicion/output/contenido/whatsapp/BORRADOR_whatsapp_01.md`,
      `# Anuncio\n\nHola desde ${ciudad}.\n`,
    );
    put(
      `${b}/ENTREGA-DRIVE.md`,
      `# Drive\n\nCarpeta: https://drive.google.com/drive/folders/abc123${id.slice(-3)}\n`,
    );
    put(`${b}/private/presupuesto.md`, "# secreto\n\nTotal 50000 MXN\n");
  }
  put("PLAN-INTERNO.md", "# plan\n");
  put("scripts/x.ts", "export {}\n");
}

let dir: string;
let pkg: LoadedPackage;

const ctx = (
  eventos: Principal["eventos"],
  p: LoadedPackage = pkg,
): Context => ({
  pkg: p,
  principal: { id: "persona", eventos },
  now: NOW,
});

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "rbr-mcp-"));
  fixture(join(dir, "repo"));
  writePackage(
    join(dir, "pkg"),
    collectPackage(worktreeSource(join(dir, "repo")), NOW),
  );
  pkg = loadPackage(join(dir, "pkg"));
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("classify", () => {
  it("admits method files and the event files in the allow-list", () => {
    expect(classify("_playbook/pilares/sponsors/playbook.md")).toMatchObject({
      audiencia: "metodo",
      pilar: "sponsors",
    });
    expect(classify(`eventos/${SLP}/EVENTO.md`)).toMatchObject({
      audiencia: "evento",
      evento: SLP,
    });
    expect(
      classify(`eventos/${SLP}/04_operaciones/output/compras.md`),
    ).toMatchObject({
      evento: SLP,
      pilar: "operaciones",
      etapa: "04_operaciones",
    });
  });
  it("rejects private folders, non-markdown, assets and unlisted files", () => {
    for (const p of [
      `eventos/${SLP}/01_presupuesto/private/presupuesto.md`,
      `eventos/${SLP}/notas.private.md`,
      "_private/export.md",
      "private/x.md",
      "inbox/x.md",
      `eventos/${SLP}/02_adquisicion/output/assets/logo.png`,
      `eventos/${SLP}/GUIA-WHATSAPP.txt`,
      `eventos/${SLP}/otro.md`,
      `eventos/${SLP}/02_adquisicion/notas.md`,
      "eventos/no-es-un-id/EVENTO.md",
      "PLAN-MCP-RBR.md",
      "mc.md",
      "scripts/lib/mcp-package.ts",
      "_templates/evento/EVENTO.md",
    ])
      expect(classify(p), p).toBeNull();
  });
});

describe("collectPackage", () => {
  it("includes only allow-listed files", () => {
    const ids = pkg.manifest.docs.map((d) => d.id);
    expect(ids).toContain(
      `eventos/${SLP}/04_operaciones/output/proveedores.md`,
    );
    expect(
      ids.some(
        (i) =>
          i.includes("private") || i.includes("PLAN") || i.includes("scripts"),
      ),
    ).toBe(false);
    expect(pkg.manifest.eventos).toEqual([SLP, OTRO]);
  });
  it.each([
    ["un correo", "Escribe a ana@example.com"],
    ["un teléfono", "Llama al 444 123 4567 hoy"],
  ])("refuses a file with %s", (_n, text) => {
    const root = join(dir, "leak");
    rmSync(root, { recursive: true, force: true });
    fixture(root);
    writeFileSync(
      join(root, `eventos/${SLP}/EVENTO.md`),
      `${EVENTO(SLP, "SLP", "2026-11-28")}\n${text}\n`,
    );
    expect(() => collectPackage(worktreeSource(root))).toThrow(
      /no deben distribuirse/,
    );
  });
  it("refuses a money amount in sponsors output but not in the event sheet", () => {
    const root = join(dir, "amount");
    rmSync(root, { recursive: true, force: true });
    fixture(root);
    writeFileSync(
      join(root, `eventos/${SLP}/EVENTO.md`),
      `${EVENTO(SLP, "SLP", "2026-11-28")}\nBoleto $500 MXN\n`,
    );
    expect(() => collectPackage(worktreeSource(root))).not.toThrow();
    mkdirSync(join(root, `eventos/${SLP}/03_sponsors/output`), {
      recursive: true,
    });
    writeFileSync(
      join(root, `eventos/${SLP}/03_sponsors/output/sponsors.md`),
      "# S\n\nAporte USD 5000\n",
    );
    expect(() => collectPackage(worktreeSource(root))).toThrow(/monto/);
  });
  it("keeps the last valid package when a new build fails", () => {
    const out = join(dir, "pkg");
    const before = readFileSync(join(out, "manifest.json"), "utf8");
    const root = join(dir, "broken");
    rmSync(root, { recursive: true, force: true });
    fixture(root);
    writeFileSync(
      join(root, `eventos/${SLP}/respuestas.md`),
      "contacto: a@b.co\n",
    );
    expect(() =>
      writePackage(out, collectPackage(worktreeSource(root))),
    ).toThrow();
    expect(readFileSync(join(out, "manifest.json"), "utf8")).toBe(before);
    expect(existsSync(`${out}.nuevo`)).toBe(false);
  });
  it("reads committed files from git, not the working tree", () => {
    const root = join(dir, "git");
    rmSync(root, { recursive: true, force: true });
    fixture(root);
    const git = (...a: string[]) =>
      execFileSync(
        "git",
        ["-c", "user.email=t@t.t", "-c", "user.name=t", ...a],
        { cwd: root },
      );
    git("init", "-q");
    git("add", ".");
    git("commit", "-qm", "base");
    writeFileSync(join(root, `eventos/${SLP}/dudas.md`), "# sin commit\n");
    writeFileSync(
      join(root, `eventos/${SLP}/EVENTO.md`),
      "editado sin commit a@b.co\n",
    );
    const res = collectPackage(gitSource(root));
    expect(res.manifest.origen).toBe("git");
    expect(res.manifest.revision).toMatch(/^[0-9a-f]{40}$/);
    expect(res.files.has(`eventos/${SLP}/dudas.md`)).toBe(false);
    expect(res.files.get(`eventos/${SLP}/EVENTO.md`)).toContain(
      "San Luis Potosí",
    );
  });
  it("is deterministic about version for the same content", () => {
    const a = collectPackage(worktreeSource(join(dir, "repo")), NOW);
    expect(a.manifest.version).toBe(pkg.manifest.version);
  });
});

describe("loadPackage", () => {
  it("refuses a file that no longer matches the manifest", () => {
    const copy = join(dir, "tampered");
    writePackage(copy, collectPackage(worktreeSource(join(dir, "repo")), NOW));
    writeFileSync(
      join(copy, "content", `eventos/${SLP}/EVENTO.md`),
      "cambiado",
    );
    expect(() => loadPackage(copy)).toThrow(/no coincide/);
  });
  it("refuses a manifest that lists a file outside the allow-list", () => {
    const copy = join(dir, "forged");
    writePackage(copy, collectPackage(worktreeSource(join(dir, "repo")), NOW));
    const m = JSON.parse(readFileSync(join(copy, "manifest.json"), "utf8"));
    m.docs.push({ ...m.docs[0], id: "private/x.md" });
    writeFileSync(join(copy, "manifest.json"), JSON.stringify(m));
    expect(() => loadPackage(copy)).toThrow(/no permitido/);
  });
  it("explains how to build a missing package", () => {
    expect(() => loadPackage(join(dir, "nada"))).toThrow(/mcp:paquete/);
  });
});

describe("access control", () => {
  it("lists only the events granted", () => {
    const out = rbrIniciar(ctx([SLP]));
    expect(out).toContain(SLP);
    expect(out).not.toContain(OTRO);
    expect(rbrIniciar(ctx([]))).toContain("Ninguno");
    expect(rbrIniciar(ctx("*"))).toContain(OTRO);
  });
  it("denies an event that was not granted, and malformed ids", () => {
    for (const evento of [
      OTRO,
      "../../etc/passwd",
      `${SLP}/../${OTRO}`,
      "2099-01-01-ZZZ",
      "",
    ]) {
      expect(() => rbrConsultarEvento(ctx([SLP]), { evento }), evento).toThrow(
        ToolError,
      );
      expect(() => rbrMisPendientes(ctx([SLP]), { evento }), evento).toThrow(
        ToolError,
      );
      expect(() => rbrMateriales(ctx([SLP]), { evento }), evento).toThrow(
        ToolError,
      );
    }
  });
  it("search never returns another event's text", () => {
    const own = rbrBuscar(ctx([SLP]), { consulta: "jardín secreto catering" });
    expect(own).toContain("San Luis Potosí");
    expect(own).not.toContain("Bahía");
    expect(() =>
      rbrBuscar(ctx([SLP]), { consulta: "catering", evento: OTRO }),
    ).toThrow(ToolError);
    expect(rbrBuscar(ctx([]), { consulta: "jardín secreto" })).toMatch(
      /Sin resultados/,
    );
  });
  it("a role is context, not access", () => {
    expect(() =>
      rbrMisPendientes(ctx([]), { evento: SLP, rol: "ops_central" }),
    ).toThrow(/acceso/);
  });
});

describe("tools", () => {
  it("search finds method content, ignores accents and cites source and version", () => {
    const out = rbrBuscar(ctx([]), { consulta: "SNÁCKS una semana" });
    expect(out).toContain("_playbook/pilares/operaciones/playbook.md › Snacks");
    expect(out).toContain(pkg.manifest.version);
  });
  it("says there is no source instead of inventing one", () => {
    const out = rbrBuscar(ctx([SLP]), {
      consulta: "cuota de parqueo del helipuerto",
    });
    expect(out).toMatch(/Sin resultados/);
    expect(out).toMatch(/no inventes|no lo des por hecho/);
  });
  it("pending tasks use the event-local date and the role filter", () => {
    // 18:00 UTC on the 20th is still the 20th in Mexico; 04:00 UTC on the 21st is the 20th too.
    expect(localToday(new Date("2026-11-21T04:00:00Z"), "mx")).toBe(
      "2026-11-20",
    );
    expect(localToday(new Date("2026-11-21T04:00:00Z"), null)).toBe(
      "2026-11-21",
    );
    const out = rbrMisPendientes(ctx([SLP]), { evento: SLP, rol: "oos" });
    expect(out).toContain("T001 · 2026-11-18 · VENCIDA");
    expect(out).not.toContain("T002");
    expect(out).not.toContain("T003");
    expect(out).not.toContain("T004");
    expect(out).toContain("faltan 8 días");
    expect(out).not.toContain("npm run");
  });
  it("event summary keeps 'por confirmar' visible", () => {
    const out = rbrConsultarEvento(ctx([SLP]), { evento: SLP });
    expect(out).toContain("por confirmar");
    expect(out).toContain("Respuestas por confirmar: N05");
    expect(out).toContain("1 hechas, 1 en curso, 2 pendientes");
  });
  it("process guide gives the deliverable and the human check", () => {
    const out = rbrGuiarProceso(ctx([SLP]), {
      pilar: "operaciones",
      evento: SLP,
    });
    expect(out).toContain("proveedores.md");
    expect(out).toContain("Confirma el menú con una persona");
    expect(rbrGuiarProceso(ctx([]), { pilar: "operaciones" })).not.toContain(
      "Confirma el menú",
    );
    expect(() => rbrGuiarProceso(ctx([]), { pilar: "finanzas" })).toThrow(
      ToolError,
    );
  });
  it("materials list drafts and drive links of the event only", () => {
    const out = rbrMateriales(ctx([SLP]), { evento: SLP });
    expect(out).toContain("BORRADOR_whatsapp_01.md");
    expect(out).toContain("estado: borrador");
    expect(out).toContain("drive.google.com/drive/folders/abc123SLP");
    expect(out).not.toContain("abc123BBB");
    expect(
      rbrMateriales(ctx([SLP]), { evento: SLP, canal: "correo" }),
    ).toContain("Aún no hay materiales");
  });
  it("warns when the package is old", () => {
    const old = { ...ctx([SLP]), now: new Date("2026-12-20T00:00:00Z") };
    expect(rbrIniciar(old)).toMatch(/AVISO: el paquete tiene 30 días/);
  });
  it("chunks at headings and ranks heading hits first", () => {
    const chunks = chunkDoc(
      "a.md",
      "# T\n\nintro\n\n## Venue\n\nlugar\n\n## Otro\n\nvenue venue venue\n",
    );
    expect(chunks.map((c) => c.heading)).toEqual(["T", "Venue", "Otro"]);
    expect(searchChunks(chunks, "venue")[0]?.heading).toBe("Venue");
    expect(searchChunks(chunks, "la de")).toEqual([]);
  });
});

describe("protocol", () => {
  async function connect(eventos: Principal["eventos"]) {
    const server = createRbrServer(pkg, { id: "persona", eventos }, () => NOW);
    const client = new Client({ name: "test", version: "0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    return client;
  }
  const text = (r: unknown) =>
    ((r as { content: { text: string }[] }).content[0] as { text: string })
      .text;

  it("exposes six read-only tools and nothing that writes, sends or pays", async () => {
    const client = await connect([SLP]);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "rbr_buscar",
      "rbr_consultar_evento",
      "rbr_guiar_proceso",
      "rbr_iniciar",
      "rbr_materiales",
      "rbr_mis_pendientes",
    ]);
    for (const t of tools) expect(t.annotations?.readOnlyHint).toBe(true);
    expect((await client.getServerCapabilities())?.tools).toBeDefined();
    expect(client.getInstructions()).toMatch(/no inventes/i);
  });
  it("answers a call end to end", async () => {
    const client = await connect([SLP]);
    const r = await client.callTool({
      name: "rbr_mis_pendientes",
      arguments: { evento: SLP, rol: "oos" },
    });
    expect(text(r)).toContain("T001");
  });
  it("rejects invalid parameters before reaching a handler", async () => {
    const client = await connect([SLP]);
    for (const args of [
      { evento: "../../x" },
      { evento: SLP, rol: "dios" },
      { evento: SLP, extra: 1, rol: 5 },
    ]) {
      const r = await client
        .callTool({ name: "rbr_mis_pendientes", arguments: args })
        .catch(() => ({ isError: true }));
      expect((r as { isError?: boolean }).isError).toBe(true);
    }
  });
  it("returns a safe message for a denied event", async () => {
    const client = await connect([SLP]);
    const r = await client.callTool({
      name: "rbr_consultar_evento",
      arguments: { evento: OTRO },
    });
    expect((r as { isError?: boolean }).isError).toBe(true);
    expect(text(r)).toMatch(/acceso/);
    expect(text(r)).not.toContain(dir);
  });
});

describe("the real repository", () => {
  it("builds a package without leaks and loads it", () => {
    const res = collectPackage(worktreeSource(REAL), NOW);
    expect(res.manifest.eventos.length).toBeGreaterThan(0);
    expect(res.manifest.docs.some((d) => d.id.includes("private/"))).toBe(
      false,
    );
    expect(
      res.manifest.docs.some((d) => d.id.startsWith("_playbook/pilares/")),
    ).toBe(true);
  });
});
