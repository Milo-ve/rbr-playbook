import { hasMoneyAmount } from "./check";
import { EMAIL, PHONE } from "./site";

/** Commands the skill runs; each one becomes `scripts/<name>.mjs` in the pack. */
export const PORTABLE_SCRIPTS = {
  stamp: "scripts/stamp-event.ts",
  siguiente: "scripts/siguiente.ts",
  mark: "scripts/mark-task.ts",
  check: "scripts/check.ts",
  index: "scripts/build-index.ts",
} as const;

/** Method folders copied into the pack. Events, `private/` and the site are never included. */
export const METHOD_DIRS = ["_playbook", "_templates"] as const;

const SETUP = `## Antes de empezar (una sola vez)

Esta skill trae el método y los comandos dentro de su carpeta. \`$SKILL_DIR\` es la carpeta donde está este archivo.

1. Trabaja en una carpeta propia para los eventos. Si no tiene \`_playbook/\`, cópialo: \`mkdir -p eventos && cp -R "$SKILL_DIR/method/." .\`
2. Los comandos necesitan Node 22 o más nuevo (\`node -v\`) y se corren desde esa carpeta de trabajo.
3. Si no puedes correr comandos, dilo: aún puedes responder dudas leyendo \`$SKILL_DIR/method/_playbook\`, pero no crear el evento.
4. Los eventos quedan en \`eventos/\` de esa carpeta. La skill no guarda nada en otro lado.

`;

/**
 * Turns the repository skill into the portable one: commands run the bundled scripts and
 * links point at the workspace copy of the method. Throws if anything repo-specific is left.
 */
export function portableSkill(source: string): string {
  let out = source
    .replace(
      /npm run (stamp|siguiente|mark|check|index)(?: -- )?([^`]*)/g,
      (_all, name: string, rest: string) =>
        `node "$SKILL_DIR/scripts/${name}.mjs"${rest ? ` ${rest.trim()}` : ""}`,
    )
    .replace(/\.\.\/\.\.\/\.\.\//g, "");

  const marker = "\n## 1. ";
  const at = out.indexOf(marker);
  if (at === -1) throw new Error("SKILL.md no tiene la sección 1");
  out = `${out.slice(0, at + 1)}${SETUP}${out.slice(at + 1)}`;

  const left = /npm run|\.\.\/\.\.\//.exec(out);
  if (left) throw new Error(`Quedó algo del repositorio en la skill: ${left[0]}`);
  return out;
}

/**
 * Amounts that are part of the method, not of a deal. Each needs a decision from the owner
 * before the pack is shared, so they are listed here one by one instead of ignoring amounts.
 */
export const METHOD_AMOUNTS = ["35 USD por persona", "por 1 USD"];

/**
 * Files whose whole job is to state method averages, so amounts in them are intended.
 * Emails and phone numbers are still checked. Adding a file here is a decision to share it.
 */
export const METHOD_AMOUNT_FILES = ["_playbook/pilares/finanzas/promedios.md"];

/** Emails, phone numbers and money amounts found in the files that would be shared. */
export function findBundleLeaks(files: Map<string, string>): string[] {
  const leaks: string[] = [];
  for (const [path, text] of files) {
    let clean = text.replace(/\d{4}-\d{2}-\d{2}/g, "");
    for (const ok of METHOD_AMOUNTS) clean = clean.split(ok).join("");
    if (EMAIL.test(clean)) leaks.push(`${path}: parece un correo`);
    if (PHONE.test(clean)) leaks.push(`${path}: parece un teléfono`);
    const amountsAllowed = METHOD_AMOUNT_FILES.some((f) => path.endsWith(f));
    if (!amountsAllowed && hasMoneyAmount(clean)) leaks.push(`${path}: parece un monto`);
  }
  return leaks;
}

export const LEEME = `# Skill /rbr

Prepara, con Claude, un evento de Release Before Ready en cualquier ciudad: te entrevista por pilar, crea el evento, genera los materiales, dice qué sigue y responde dudas desde el playbook.

## Instalar

- **Claude Code:** descomprime esta carpeta en \`~/.claude/skills/\` (queda \`~/.claude/skills/rbr/SKILL.md\`).
- **Cowork o Claude.ai:** sube el .zip en la sección de skills de tu cuenta. El nombre exacto del menú cambia con el tiempo.

## Usar

1. Crea una carpeta vacía para tus eventos y ábrela con Claude.
2. Escribe \`/rbr\` y cuéntale qué necesitas. Ejemplo: "Quiero hacer un RBR en mi ciudad".
3. Revisa lo que deja en archivos, edítalo y mándalo tú. Nada se envía ni se publica solo.

Necesitas Node 22 o más nuevo.

## Qué contiene

El método de RBR (playbooks, preguntas, regiones y plantillas) y cinco comandos. No contiene eventos, sponsors, montos ni datos de participantes. Compártela solo con quien deba conocer el método.
`;
