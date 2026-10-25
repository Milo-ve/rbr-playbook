import { resolve } from "node:path";
import { runChecks } from "./lib/check";
import { projectRoot } from "./lib/root";

const root = projectRoot(import.meta.url);
const issues = runChecks(root);

for (const i of issues)
  console.log(
    `${i.level === "error" ? "ERROR" : "AVISO"}  ${i.file}: ${i.message}`,
  );

const errors = issues.filter((i) => i.level === "error").length;
console.log(errors === 0 ? "OK: 0 errores." : `${errors} error(es).`);
process.exit(errors === 0 ? 0 : 1);
