import { parseArgs } from "node:util";
import { agregar, codigoNuevo, listar, quitar, wranglerKv } from "./lib/acceso";
import { VIGENCIA_DIAS } from "./lib/codigos";

/** Who is signed up in the RBR connector's KV: list, add, remove, and make invitation codes. */
const USO = `Uso: npm run mcp:acceso -- <comando> [--local] [--persist-to DIR]

  listar                       Quién está dado de alta en KV (no incluye lo que dice RBR_ACCESS)
  agregar <identidad> <evento> Da de alta. Evento: 2026-11-28-SLP, varios con coma, o "*"
  quitar <identidad>           Quita el alta y bloquea que vuelva a entrar con el código
  codigo <evento>              Genera un código nuevo y la entrada de RBR_CODIGOS

Identidad: github:usuario, google:correo@ejemplo.com, o solo "usuario" (GitHub).
Sin --local actúa sobre el KV real de Cloudflare.`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    local: { type: "boolean", default: false },
    "persist-to": { type: "string" },
  },
});

try {
  const [comando, a, b] = positionals;
  const deps = {
    kv: wranglerKv({
      config: "wrangler.mcp.jsonc",
      binding: "OAUTH_KV",
      local: values.local ?? false,
      persistTo: values["persist-to"],
    }),
    ahora: () => new Date(),
  };
  if (comando === "listar") {
    const filas = await listar(deps.kv);
    if (filas.length === 0) console.log("Nadie en KV.");
    for (const f of filas)
      console.log(
        `${f.identidad}\t${f.eventos === "*" ? "*" : f.eventos.join(",")}\t${f.desde.slice(0, 10)}\t${f.via}`,
      );
  } else if (comando === "agregar" && a && b) {
    console.log(`Alta: ${await agregar(deps, a, b)} → ${b}`);
  } else if (comando === "quitar" && a) {
    console.log(
      (await quitar(deps, a))
        ? `Baja: ${a}. Ya no puede usar el conector ni darse de alta con el código.`
        : `${a} no estaba en KV; queda bloqueado para el código. Si está en RBR_ACCESS, edita ese secreto.`,
    );
  } else if (comando === "codigo" && a) {
    const c = await codigoNuevo(a, deps.ahora());
    console.log(
      `Código para ${c.evento} (vale ${VIGENCIA_DIAS} días): ${c.codigo}`,
    );
    console.log(
      "Compártelo por un canal privado; no queda guardado en ningún lado.",
    );
    console.log(
      "\nCopia esto al secreto (si ya hay otros eventos, une las entradas en un solo objeto):",
    );
    console.log(
      `  npx wrangler secret put RBR_CODIGOS --config wrangler.mcp.jsonc`,
    );
    console.log(`  ${c.secreto}`);
  } else {
    console.log(USO);
    process.exit(comando ? 1 : 0);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
