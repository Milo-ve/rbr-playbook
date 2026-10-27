import { execFileSync, spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hex, normalizar, sha256 } from "./lib/codigos";

/**
 * End to end against `wrangler dev` with fake GitHub and Google servers: client registration,
 * /authorize, consent, provider choice, callback, invitation code, token and MCP calls, plus the
 * refusals. Needs worker/paquete.generated.json (`npm run mcp:worker`). Run: npx tsx scripts/e2e-acceso.ts
 */
const PORT = 8799;
const BASE = `http://localhost:${PORT}`;
const SLP = "2026-11-28-SLP";
const CODIGO = "K7M2-9QXP-4TBH";
const REDIRECT = "http://localhost:9999/cb";
const EMAIL_NUEVO = "persona.nueva@example.com";

// ---- Fake providers --------------------------------------------------------------------------

interface Perfil {
  proveedor: "github" | "google";
  datos: Record<string, unknown>;
}
let siguiente: Perfil | undefined;
const tickets = new Map<string, Perfil>();

function mock(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://mock");
  const chunks: Buffer[] = [];
  req.on("data", (c: Buffer) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks).toString();
    const json = (o: unknown, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(o));
    };
    if (
      url.pathname === "/login/oauth/authorize" ||
      url.pathname === "/o/oauth2/v2/auth"
    ) {
      const ticket = randomBytes(8).toString("hex");
      tickets.set(ticket, siguiente!);
      const back = new URL(url.searchParams.get("redirect_uri")!);
      back.searchParams.set("code", ticket);
      back.searchParams.set("state", url.searchParams.get("state")!);
      res.writeHead(302, { Location: back.toString() });
      return res.end();
    }
    if (url.pathname === "/login/oauth/access_token")
      return json({ access_token: JSON.parse(body).code });
    if (url.pathname === "/token")
      return json({ access_token: new URLSearchParams(body).get("code") });
    if (url.pathname === "/user" || url.pathname === "/v1/userinfo") {
      const perfil = tickets.get(
        (req.headers.authorization ?? "").replace("Bearer ", ""),
      );
      return perfil ? json(perfil.datos) : json({}, 401);
    }
    json({ error: "no" }, 404);
  });
}

// ---- A browser and an MCP client -------------------------------------------------------------

class Navegador {
  cookies = new Map<string, string>();
  ip = "10.0.0.1";
  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (this.cookies.size)
      headers.set(
        "Cookie",
        [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
      );
    headers.set("CF-Connecting-IP", this.ip);
    const res = await fetch(path.startsWith("http") ? path : BASE + path, {
      ...init,
      headers,
      redirect: "manual",
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair = ""] = c.split(";");
      const i = pair.indexOf("=");
      if (/Max-Age=0/i.test(c) || i === pair.length - 1)
        this.cookies.delete(pair.slice(0, i));
      else this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return res;
  }
  form(path: string, fields: Record<string, string>) {
    return this.fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields),
    });
  }
}

const b64 = (b: Buffer) => b.toString("base64url");
const campo = (html: string, name: string) =>
  new RegExp(`name="${name}" value="([^"]*)"`).exec(html)?.[1] ?? "";
const alerta = (html: string) => /role="alert">([^<]*)</.exec(html)?.[1];

async function registrar(): Promise<string> {
  const res = await fetch(`${BASE}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "E2E",
      redirect_uris: [REDIRECT],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  if (res.status !== 201) throw new Error(`DCR ${res.status}`);
  return ((await res.json()) as { client_id: string }).client_id;
}

/** Everything up to the provider's redirect back to /callback; returns what /callback answered. */
async function iniciarSesion(
  clientId: string,
  perfil: Perfil,
  ip = "10.0.0.1",
) {
  const nav = new Navegador();
  nav.ip = ip;
  const verifier = b64(randomBytes(32));
  const q = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT,
    scope: "mcp:read",
    state: "estado-cliente",
    code_challenge: b64(createHash("sha256").update(verifier).digest()),
    code_challenge_method: "S256",
    resource: `${BASE}/mcp`,
  });
  const consent = await nav.fetch(`/authorize?${q}`);
  const consentHtml = await consent.text();
  if (consent.status !== 200 || !consentHtml.includes("Permitir"))
    throw new Error(`consentimiento ${consent.status}`);
  const eleccion = await nav.form("/authorize", {
    handle: campo(consentHtml, "handle"),
    decision: "approve",
  });
  const eleccionHtml = await eleccion.text();
  const proveedor = await nav.form("/proveedor", {
    handle: campo(eleccionHtml, "handle"),
    proveedor: perfil.proveedor,
  });
  const aProveedor = proveedor.headers.get("Location") ?? "";
  siguiente = perfil;
  const vuelta = await fetch(aProveedor, { redirect: "manual" });
  const callback = await nav.fetch(vuelta.headers.get("Location")!);
  return { nav, verifier, clientId, eleccionHtml, aProveedor, callback };
}

/** From the redirect with `code` to an access token. */
async function token(
  s: { verifier: string; clientId: string },
  redirect: string,
): Promise<string> {
  const code = new URL(redirect).searchParams.get("code")!;
  const res = await fetch(`${BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT,
      client_id: s.clientId,
      code_verifier: s.verifier,
    }),
  });
  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) throw new Error(`token ${res.status}`);
  return body.access_token;
}

let rpcId = 0;
async function mcp(tok: string, method: string, params: unknown = {}) {
  const res = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tok}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
  });
  const text = await res.text();
  let body: any;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body };
}
const texto = (r: { body: any }) =>
  (r.body?.result?.content ?? [])
    .map((c: { text: string }) => c.text)
    .join("\n");

// ---- Checks -----------------------------------------------------------------------------------

let fallos = 0;
function ok(cond: unknown, nombre: string, detalle = "") {
  console.log(
    `${cond ? "  ok " : "FALLA"}  ${nombre}${cond ? "" : detalle ? ` → ${detalle}` : ""}`,
  );
  if (!cond) fallos++;
}

async function esperarServidor() {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${BASE}/`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("wrangler dev no arrancó");
}

async function main() {
  const persist = mkdtempSync(join(tmpdir(), "rbr-e2e-"));
  const mockServer = createServer(mock);
  await new Promise<void>((r) => mockServer.listen(0, r));
  const mockUrl = `http://localhost:${(mockServer.address() as { port: number }).port}`;

  const access = JSON.stringify({
    usuarios: { "e2e-gh": [SLP], "google:lista@example.com": [SLP] },
  });
  const codigos = JSON.stringify({
    [SLP]: {
      codigo: `sha256:${hex(await sha256(normalizar(CODIGO)))}`,
      emitido: new Date().toISOString().slice(0, 10),
    },
  });
  const vars = {
    PUBLIC_URL: BASE,
    GITHUB_MOCK_URL: mockUrl,
    GOOGLE_MOCK_URL: mockUrl,
    GITHUB_CLIENT_ID: "gh",
    GITHUB_CLIENT_SECRET: "gh-s",
    GOOGLE_CLIENT_ID: "g",
    GOOGLE_CLIENT_SECRET: "g-s",
    RBR_ACCESS: access,
    RBR_CODIGOS: codigos,
  };
  const wrangler = spawn(
    "npx",
    [
      "wrangler",
      "dev",
      "--config",
      "wrangler.mcp.jsonc",
      "--port",
      String(PORT),
      "--local",
      "--persist-to",
      persist,
      ...Object.entries(vars).flatMap(([k, v]) => ["--var", `${k}:${v}`]),
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let log = "";
  wrangler.stdout.on("data", (d) => (log += d));
  wrangler.stderr.on("data", (d) => (log += d));
  const acceso = (...args: string[]) =>
    execFileSync(
      "npx",
      [
        "tsx",
        "scripts/mcp-acceso.ts",
        ...args,
        "--local",
        "--persist-to",
        persist,
      ],
      { encoding: "utf8" },
    );

  try {
    await esperarServidor();
    const clientId = await registrar();
    ok(clientId, "registro dinámico de cliente (DCR)");

    console.log("\n1. Quien ya está en RBR_ACCESS entra directo");
    {
      const s = await iniciarSesion(clientId, {
        proveedor: "github",
        datos: { id: 11, login: "E2E-GH" },
      });
      ok(
        s.eleccionHtml.includes("Continuar con GitHub") &&
          s.eleccionHtml.includes("Continuar con Google"),
        "pantalla de elección con los dos proveedores",
      );
      ok(
        new URL(s.aProveedor).origin === mockUrl &&
          s.aProveedor.includes("code_challenge_method=S256"),
        "redirige al proveedor elegido con PKCE",
      );
      ok(
        s.callback.status === 302,
        "GitHub (clave sin prefijo, formato anterior): sin pedir código",
        String(s.callback.status),
      );
      const tok = await token(s, s.callback.headers.get("Location")!);
      const init = await mcp(tok, "initialize", {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "e2e", version: "1" },
      });
      ok(
        init.status === 200 && init.body.result?.serverInfo,
        "initialize",
        JSON.stringify(init.body).slice(0, 120),
      );
      const list = await mcp(tok, "tools/list");
      ok(
        list.body.result?.tools?.length === 6,
        "tools/list devuelve las 6 herramientas",
      );
      const call = await mcp(tok, "tools/call", {
        name: "rbr_consultar_evento",
        arguments: { evento: SLP },
      });
      ok(
        call.status === 200 &&
          !call.body.result?.isError &&
          texto(call).length > 50,
        "tools/call rbr_consultar_evento del evento propio",
      );
      const otro = await mcp(tok, "tools/call", {
        name: "rbr_consultar_evento",
        arguments: { evento: "2026-12-05-CDM" },
      });
      ok(otro.body.result?.isError === true, "otro evento: rechazado");
    }
    {
      const s = await iniciarSesion(clientId, {
        proveedor: "google",
        datos: { sub: "g1", email: "Lista@Example.com", email_verified: true },
      });
      ok(
        s.callback.status === 302,
        "Google en RBR_ACCESS (google:correo), sin pedir código",
        String(s.callback.status),
      );
    }

    console.log("\n2. Alta con código");
    let tokNuevo = "";
    {
      const s = await iniciarSesion(clientId, {
        proveedor: "google",
        datos: { sub: "g2", email: EMAIL_NUEVO, email_verified: true },
      });
      const html = await s.callback.text();
      ok(
        s.callback.status === 200 && html.includes("Código de invitación"),
        "persona sin alta: pantalla de código, sin token",
      );
      ok(!html.includes(EMAIL_NUEVO), "la pantalla no muestra el correo");
      const mal = await s.nav.form("/codigo", {
        handle: campo(html, "handle"),
        codigo: "NO-ES-EL-CODIGO",
      });
      const malHtml = await mal.text();
      ok(
        mal.status === 400 && !!alerta(malHtml),
        "código incorrecto: error",
        String(mal.status),
      );
      const bien = await s.nav.form("/codigo", {
        handle: campo(malHtml, "handle"),
        codigo: CODIGO.toLowerCase(),
      });
      ok(
        bien.status === 302,
        "código correcto (en minúsculas): redirige a la app",
        String(bien.status),
      );
      tokNuevo = await token(s, bien.headers.get("Location")!);
      const call = await mcp(tokNuevo, "tools/call", {
        name: "rbr_iniciar",
        arguments: {},
      });
      ok(
        call.status === 200 && texto(call).includes(SLP),
        "tools/call con la alta nueva",
      );
      ok(
        !texto(call).includes(EMAIL_NUEVO) &&
          !JSON.stringify(call.body).includes("example.com"),
        "la respuesta del MCP no contiene el correo",
      );
      const lista = acceso("listar");
      ok(
        lista.includes(`google:${EMAIL_NUEVO}`) && lista.includes(SLP),
        "mcp:acceso listar muestra el alta",
        lista,
      );
      const repetir = await s.nav.form("/codigo", {
        handle: campo(html, "handle"),
        codigo: CODIGO,
      });
      ok(repetir.status === 400, "el paso pendiente no se puede reutilizar");
    }

    console.log("\n3. Rechazos");
    {
      const s = await iniciarSesion(clientId, {
        proveedor: "google",
        datos: {
          sub: "g3",
          email: "sin.verificar@example.com",
          email_verified: false,
        },
      });
      ok(
        s.callback.status === 403,
        "correo de Google sin verificar",
        String(s.callback.status),
      );
      ok(
        !(await mcp("token-inventado", "tools/list")).status
          .toString()
          .startsWith("2"),
        "sin token no hay MCP",
      );
    }
    {
      const s = await iniciarSesion(
        clientId,
        { proveedor: "github", datos: { id: 33, login: "intento-fallido" } },
        "10.0.0.33",
      );
      let html = await s.callback.text();
      let ultimo = 0;
      for (let i = 0; i < 6; i++) {
        const res = await s.nav.form("/codigo", {
          handle: campo(html, "handle"),
          codigo: `MAL-${i}`,
        });
        ultimo = res.status;
        html = await res.text();
        if (ultimo !== 400) break;
      }
      ok(ultimo === 429, "tras 5 códigos malos: bloqueado", String(ultimo));
      const otra = await iniciarSesion(
        clientId,
        { proveedor: "github", datos: { id: 33, login: "intento-fallido" } },
        "10.0.0.34",
      );
      const res = await otra.nav.form("/codigo", {
        handle: campo(await otra.callback.text(), "handle"),
        codigo: CODIGO,
      });
      ok(
        res.status === 429,
        "sigue bloqueado con el código bueno y otra IP (por identidad)",
        String(res.status),
      );
    }
    {
      // The same login name on the other provider is a different person.
      const s = await iniciarSesion(clientId, {
        proveedor: "google",
        datos: { sub: "g4", email: "e2e-gh@example.com", email_verified: true },
      });
      ok(
        s.callback.status === 200,
        "mismo nombre que un login de GitHub con acceso, en Google: no hereda el acceso",
        String(s.callback.status),
      );
    }

    console.log("\n4. Baja");
    {
      const antes = await mcp(tokNuevo, "tools/list");
      ok(antes.status === 200, "antes de la baja el token sirve");
      acceso("quitar", `google:${EMAIL_NUEVO}`);
      const despues = await mcp(tokNuevo, "tools/list");
      ok(
        despues.status === 403,
        "tras la baja, el mismo token recibe 403 al instante",
        String(despues.status),
      );
      const s = await iniciarSesion(clientId, {
        proveedor: "google",
        datos: { sub: "g2", email: EMAIL_NUEVO, email_verified: true },
      });
      ok(
        s.callback.status === 403,
        "dado de baja, ni con el código vuelve a entrar",
        String(s.callback.status),
      );
      acceso("agregar", `google:${EMAIL_NUEVO}`, SLP);
      ok(
        (await mcp(tokNuevo, "tools/list")).status === 200,
        "mcp:acceso agregar lo vuelve a dejar entrar",
      );
    }
  } finally {
    await new Promise((r) => setTimeout(r, 1000)); // let wrangler flush its log
    wrangler.kill("SIGTERM");
    mockServer.close();
    rmSync(persist, { recursive: true, force: true });
    if (fallos)
      console.log(
        "\n--- registro de wrangler ---\n" +
          log.split("\n").filter((l) => !/explorer|^\s*$/.test(l)).slice(-40).join("\n"),
      );
  }
  console.log(fallos ? `\n${fallos} comprobaciones fallaron` : "\nTodo bien");
  process.exit(fallos ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
