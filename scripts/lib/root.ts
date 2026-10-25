import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Folder that holds `_playbook/`, `_templates/` and `eventos/`.
 * `RBR_ROOT` wins. In the portable skill (bundled with `RBR_PORTABLE` set) it is the
 * current folder, because the scripts live inside the skill and not next to the events.
 * In the repository it is the parent of `scripts/`.
 */
export function projectRoot(metaUrl: string): string {
  if (process.env.RBR_ROOT) return resolve(process.env.RBR_ROOT);
  if (process.env.RBR_PORTABLE) return process.cwd();
  return resolve(dirname(fileURLToPath(metaUrl)), "..");
}
