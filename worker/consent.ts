import type { ConsentDescription } from "@cloudflare/workers-oauth-provider";
import type { Proveedor } from "../scripts/lib/identidad";

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `:root{color-scheme:light dark;--bg:#fff;--fg:#1a1a1a;--mut:#666;--line:#ddd;--ac:#1a1a1a;--acfg:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#161616;--fg:#eee;--mut:#aaa;--line:#333;--ac:#eee;--acfg:#161616}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif}
main{max-width:30rem;margin:0 auto;padding:2rem 16px}
h1{font-size:1.3rem}p{color:var(--mut)}strong{color:var(--fg)}
button{font:inherit;padding:.6rem 1.2rem;border-radius:.4rem;border:1px solid var(--line);background:none;color:var(--fg);cursor:pointer}
button[value=approve],button.primary{background:var(--ac);color:var(--acfg);border-color:var(--ac)}
form.elige button{display:block;width:100%;margin:.6rem 0}
input[type=text]{font:inherit;width:100%;box-sizing:border-box;padding:.6rem;margin:.4rem 0 1rem;border:1px solid var(--line);border-radius:.4rem;background:none;color:var(--fg)}
.err{color:#b00020}@media(prefers-color-scheme:dark){.err{color:#ff8a80}}`;

function shell(title: string, body: string): string {
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>${STYLE}</style><main>${body}</main></html>`;
}

/** Everything that came from the client is escaped: its name is chosen by whoever registered it. */
export function consentPage(details: ConsentDescription, handle: string): string {
  const origin = details.clientDomain
    ? `Publicada por <strong>${escapeHtml(details.clientDomain)}</strong>.`
    : "Esta aplicación se registró sola; su nombre no está verificado.";
  const local = details.redirectIsLoopback
    ? "<p><strong>Esto envía el acceso a una app en tu computadora.</strong> Continúa solo si acabas de iniciar el proceso desde ella.</p>"
    : "";
  return shell(
    "Conectar RBR",
    `<h1>¿Dejar que ${escapeHtml(details.clientName)} lea RBR por ti?</h1>
<p>${origin} El acceso se enviará a <strong>${escapeHtml(details.redirectHost)}</strong>.</p>
${local}
<p>Solo podrá <strong>leer</strong>: método, tareas y materiales de los eventos a los que tienes acceso. No envía ni publica nada.</p>
<form method="post">
<input type="hidden" name="handle" value="${escapeHtml(handle)}">
<p><button name="decision" value="approve">Permitir</button> <button name="decision" value="deny">Cancelar</button></p>
</form>`,
  );
}

export function messagePage(title: string, text: string): string {
  return shell(title, `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(text)}</p>`);
}

const NOMBRES: Record<Proveedor, string> = { github: "GitHub", google: "Google" };

/** After the client is approved: which account to sign in with. Only the configured ones appear. */
export function eleccionPage(handle: string, proveedores: Proveedor[]): string {
  const botones = proveedores
    .map((p) => `<button name="proveedor" value="${p}">Continuar con ${NOMBRES[p]}</button>`)
    .join("\n");
  return shell(
    "Iniciar sesión en RBR",
    `<h1>Inicia sesión</h1>
<p>Usa la cuenta con la que te registraste en RBR. Solo se usa para saber quién eres.</p>
<form class="elige" method="post" action="/proveedor">
<input type="hidden" name="handle" value="${escapeHtml(handle)}">
${botones}
</form>`,
  );
}

/** First time on this connector: the invitation code opens the event. `error` is already safe text. */
export function codigoPage(handle: string, proveedor: Proveedor, error?: string): string {
  return shell(
    "Código de invitación",
    `<h1>Código de invitación</h1>
<p>Iniciaste sesión con ${NOMBRES[proveedor]}, pero esa cuenta aún no tiene acceso. Escribe el código de invitación de tu evento; te lo dio el equipo central.</p>
${error ? `<p class="err" role="alert">${escapeHtml(error)}</p>` : ""}
<form method="post" action="/codigo">
<input type="hidden" name="handle" value="${escapeHtml(handle)}">
<label for="codigo">Código</label>
<input id="codigo" type="text" name="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false" required>
<button class="primary" type="submit">Continuar</button>
</form>`,
  );
}
