import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  LEEME,
  METHOD_DIRS,
  PORTABLE_SCRIPTS,
  findBundleLeaks,
  portableSkill,
} from "./lib/skill-pack";
import { projectRoot } from "./lib/root";

const root = projectRoot(import.meta.url);
const out = resolve(root, "dist", "skill", "rbr");

function textFiles(dir: string, acc = new Map<string, string>()) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) textFiles(p, acc);
    else if (name.endsWith(".md")) acc.set(relative(out, p), readFileSync(p, "utf8"));
  }
  return acc;
}

try {
  rmSync(resolve(root, "dist", "skill"), { recursive: true, force: true });
  mkdirSync(join(out, "scripts"), { recursive: true });

  for (const dir of METHOD_DIRS) {
    cpSync(join(root, dir), join(out, "method", dir), {
      recursive: true,
      filter: (src) => !src.endsWith(".DS_Store"),
    });
  }

  writeFileSync(
    join(out, "SKILL.md"),
    portableSkill(
      readFileSync(join(root, ".claude", "skills", "rbr", "SKILL.md"), "utf8"),
    ),
  );
  writeFileSync(join(out, "LEEME.md"), LEEME);

  const leaks = findBundleLeaks(textFiles(out));
  if (leaks.length > 0) throw new Error(`Datos que no deben compartirse:\n  ${leaks.join("\n  ")}`);

  for (const [name, entry] of Object.entries(PORTABLE_SCRIPTS)) {
    await build({
      entryPoints: [join(root, entry)],
      outfile: join(out, "scripts", `${name}.mjs`),
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node22",
      define: { "process.env.RBR_PORTABLE": '"1"' },
      logLevel: "silent",
    });
  }

  const zip = resolve(root, "dist", "rbr-skill.zip");
  rmSync(zip, { force: true });
  execFileSync("zip", ["-r", "-q", zip, "rbr"], { cwd: resolve(root, "dist", "skill") });
  console.log(`Skill lista: dist/skill/rbr y dist/rbr-skill.zip`);
} catch (e) {
  console.error(`Error: ${(e as Error).message}`);
  process.exit(1);
}
