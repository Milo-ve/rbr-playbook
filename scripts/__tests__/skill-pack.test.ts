import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { METHOD_DIRS, findBundleLeaks, portableSkill } from "../lib/skill-pack";

const REAL = resolve(__dirname, "..", "..");
const source = readFileSync(
  resolve(REAL, ".claude", "skills", "rbr", "SKILL.md"),
  "utf8",
);

function methodFiles(): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = resolve(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".md")) out.set(p, readFileSync(p, "utf8"));
    }
  };
  for (const d of METHOD_DIRS) walk(resolve(REAL, d));
  return out;
}

describe("portableSkill", () => {
  it("rewrites commands and links and adds the setup section", () => {
    const out = portableSkill(source);
    expect(out).not.toMatch(/npm run|\.\.\/\.\.\/\.\.\//);
    expect(out).toContain('node "$SKILL_DIR/scripts/stamp.mjs" --ciudad');
    expect(out).toContain('node "$SKILL_DIR/scripts/siguiente.mjs" --evento ID --rol ROL');
    expect(out).toContain("(_playbook/shared/banco-de-preguntas.md)");
    expect(out.indexOf("Antes de empezar")).toBeLessThan(out.indexOf("## 1. Entrevista"));
    expect(out.startsWith("---\nname: rbr\n")).toBe(true);
  });
  it("handles a command without arguments", () => {
    const out = portableSkill("# x\n\nCorre `npm run check`.\n\n## 1. Uno\n");
    expect(out).toContain('`node "$SKILL_DIR/scripts/check.mjs"`');
  });
  it("refuses a skill it cannot convert", () => {
    expect(() => portableSkill("sin secciones")).toThrow(/sección 1/);
    expect(() => portableSkill("# x\n\n## 1. Uno\n\nCorre `npm run build-site`.")).toThrow(/repositorio/);
  });
});

describe("findBundleLeaks", () => {
  it("flags emails, phones and amounts but not dates or listed method amounts", () => {
    const files = new Map([
      ["a.md", "escríbele a ana@example.com"],
      ["b.md", "llama al +52 444 123 4567"],
      ["c.md", "el sponsor pagó $5,000 MXN"],
      ["d.md", "evento 2026-11-28, swag 35 USD por persona, TC por 1 USD"],
    ]);
    expect(findBundleLeaks(files)).toEqual([
      "a.md: parece un correo",
      "b.md: parece un teléfono",
      "c.md: parece un monto",
    ]);
  });
  it("allows amounts only in the listed averages file", () => {
    const files = new Map([
      ["method/_playbook/pilares/finanzas/promedios.md", "venue 400 USD por edición, escribe a ana@example.com"],
      ["method/_playbook/otro.md", "venue 400 USD por edición"],
    ]);
    expect(findBundleLeaks(files)).toEqual([
      "method/_playbook/pilares/finanzas/promedios.md: parece un correo",
      "method/_playbook/otro.md: parece un monto",
    ]);
  });
  it("finds none in the real method folders", () => {
    expect(findBundleLeaks(methodFiles())).toEqual([]);
  });
});
