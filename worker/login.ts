import {
  authorizationErrorRedirect,
  type AuthRequest,
} from "@cloudflare/workers-oauth-provider";
import { eventosPorCodigo } from "../scripts/lib/codigos";
import {
  identidadGithub,
  identidadGoogle,
  proveedorDe,
  type Identidad,
  type Proveedor,
} from "../scripts/lib/identidad";
import { resolveAccess } from "./access";
import {
  consumirPendiente,
  crearPendiente,
  estaDeBaja,
  guardarAlta,
  intentosAgotados,
  registrarFallo,
} from "../scripts/lib/almacen";
import { codigoPage, consentPage, eleccionPage, messagePage } from "./consent";
import type { Env } from "./env";
import {
  authorizeUrl as githubUrl,
  exchangeCode as githubExchange,
  type GithubApp,
} from "./github";
import {
  CorreoNoVerificado,
  authorizeUrl as googleUrl,
  exchangeCode as googleExchange,
  type GoogleApp,
} from "./google";

export const SCOPE = "mcp:read";

/** Same text for a code that is wrong, expired or belongs to another event: it must not say which. */
const CODIGO_INVALIDO =
  "El código no es válido o ya venció. Revisa que lo escribiste completo o pide uno nuevo al equipo central.";

interface Upstream {
  verifier: string;
  proveedor: Proveedor;
}

export const html = (body: string, status = 200, headers?: Headers) => {
  const h = new Headers(headers);
  h.set("Content-Type", "text/html; charset=utf-8");
  h.set("Cache-Control", "no-store");
  h.set("Content-Security-Policy", "frame-ancestors 'none'");
  h.set("X-Frame-Options", "DENY");
  return new Response(body, { status, headers: h });
};

const redirect = (location: string, headers: Headers) => {
  headers.set("Location", location);
  return new Response(null, { status: 302, headers });
};

const isLocal = (env: Env) =>
  /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(env.PUBLIC_URL);

function githubApp(env: Env): GithubApp {
  const mock = isLocal(env) ? env.GITHUB_MOCK_URL : undefined;
  return {
    ...(mock
      ? {
          urls: {
            authorize: `${mock}/login/oauth/authorize`,
            token: `${mock}/login/oauth/access_token`,
            user: `${mock}/user`,
          },
        }
      : {}),
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
    redirectUri: `${env.PUBLIC_URL}/callback`,
  };
}

function googleApp(env: Env): GoogleApp {
  const mock = isLocal(env) ? env.GOOGLE_MOCK_URL : undefined;
  return {
    ...(mock
      ? {
          urls: {
            authorize: `${mock}/o/oauth2/v2/auth`,
            token: `${mock}/token`,
            userinfo: `${mock}/v1/userinfo`,
          },
        }
      : {}),
    clientId: env.GOOGLE_CLIENT_ID ?? "",
    clientSecret: env.GOOGLE_CLIENT_SECRET ?? "",
    redirectUri: `${env.PUBLIC_URL}/callback`,
  };
}

/** Providers that are configured; Google stays hidden until its secrets are in place. */
export function proveedoresActivos(env: Env): Proveedor[] {
  const out: Proveedor[] = [];
  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) out.push("github");
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) out.push("google");
  return out;
}

const sesionCaducada = (headers: Headers) =>
  html(
    messagePage(
      "La sesión caducó",
      "Pasaron más de diez minutos o se abrió en otro navegador. Vuelve a empezar desde tu aplicación.",
    ),
    400,
    headers,
  );

async function terminar(
  env: Env,
  original: AuthRequest,
  identidad: Identidad,
  userId: string,
  headers: Headers,
): Promise<Response> {
  const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
    request: original,
    userId,
    metadata: { proveedor: proveedorDe(identidad) },
    scope: [SCOPE],
    props: { identidad },
  });
  return redirect(redirectTo, headers);
}

/**
 * The sign-in screens, in order: client consent → choose a provider → the provider → (only for
 * someone with no access yet) invitation code → token. Returns null for any other path.
 */
export async function manejarLogin(
  request: Request,
  env: Env,
  ahora: Date = new Date(),
): Promise<Response | null> {
  const url = new URL(request.url);
  const oauth = env.OAUTH_PROVIDER;
  const kv = env.OAUTH_KV;
  const post = request.method === "POST";

  if (url.pathname === "/authorize" && request.method === "GET") {
    const auth = await oauth.parseAuthRequest(request);
    const details = await oauth.describeConsent(auth);
    const consent = await oauth.beginConsent(auth);
    return html(consentPage(details, consent.handle), 200, consent.headers);
  }

  if (url.pathname === "/authorize" && post) {
    const form = await request.formData();
    const handle = String(form.get("handle"));
    if (form.get("decision") !== "approve") {
      const denied = await oauth.denyConsent(request, handle);
      return new Response(null, { status: 302, headers: denied.headers });
    }
    const approved = await oauth.approveConsent(request, handle, {
      scope: [SCOPE],
    });
    // No redirect yet: the provider is chosen on the next screen, and only then does the library
    // create the state, because the choice travels in it.
    const headers = new Headers(approved.headers);
    const next = await crearPendiente(
      kv,
      { paso: "eleccion", request: approved.request },
      headers,
    );
    return html(eleccionPage(next, proveedoresActivos(env)), 200, headers);
  }

  if (url.pathname === "/proveedor" && post) {
    const form = await request.formData();
    const proveedor = String(form.get("proveedor")) as Proveedor;
    if (!proveedoresActivos(env).includes(proveedor))
      return html(
        messagePage(
          "No disponible",
          "Ese inicio de sesión no está disponible.",
        ),
        400,
      );
    const headers = new Headers();
    const pendiente = await consumirPendiente(
      kv,
      request,
      String(form.get("handle")),
      "eleccion",
      headers,
    );
    if (!pendiente) return sesionCaducada(headers);
    const verifier = crypto.randomUUID() + crypto.randomUUID();
    const data: Upstream = { verifier, proveedor };
    const { state, headers: out } = await oauth.beginUpstream(
      pendiente.request,
      { data, headers },
    );
    const to =
      proveedor === "google"
        ? await googleUrl(googleApp(env), state, verifier)
        : await githubUrl(githubApp(env), state, verifier);
    return redirect(to, out);
  }

  if (url.pathname === "/callback" && request.method === "GET") {
    const {
      request: original,
      data,
      headers,
    } = await oauth.finishUpstream<Upstream>(request);
    const code = url.searchParams.get("code");
    if (url.searchParams.get("error") || !code)
      return redirect(
        authorizationErrorRedirect(original, "access_denied"),
        headers,
      );

    let identidad: Identidad;
    let userId: string;
    try {
      if (data.proveedor === "google") {
        const user = await googleExchange(googleApp(env), code, data.verifier);
        identidad = identidadGoogle(user.email);
        userId = `google-${user.sub}`;
      } else {
        const user = await githubExchange(githubApp(env), code, data.verifier);
        identidad = identidadGithub(user.login);
        userId = `github-${user.id}`;
      }
    } catch (e) {
      if (e instanceof CorreoNoVerificado)
        return html(
          messagePage(
            "Correo sin verificar",
            "Tu cuenta de Google no tiene el correo verificado. Verifícalo en Google o usa otra cuenta.",
          ),
          403,
          headers,
        );
      throw e;
    }

    // The list is the gate: someone who is not on it never gets a token, not even for the method.
    if (await resolveAccess(env, identidad))
      return terminar(env, original, identidad, userId, headers);
    if (await estaDeBaja(kv, identidad)) return html(retirado(), 403, headers);
    const handle = await crearPendiente(
      kv,
      { paso: "codigo", request: original, identidad, userId },
      headers,
    );
    return html(codigoPage(handle, proveedorDe(identidad)), 200, headers);
  }

  if (url.pathname === "/codigo" && post) {
    const form = await request.formData();
    const headers = new Headers();
    const pendiente = await consumirPendiente(
      kv,
      request,
      String(form.get("handle")),
      "codigo",
      headers,
    );
    if (!pendiente?.identidad || !pendiente.userId)
      return sesionCaducada(headers);
    const { identidad, userId } = pendiente;
    const ip = request.headers.get("CF-Connecting-IP") ?? "desconocida";

    if (await estaDeBaja(kv, identidad)) return html(retirado(), 403, headers);
    if (await intentosAgotados(kv, identidad, ip))
      return html(demasiados(), 429, headers);

    const eventos = await eventosPorCodigo(
      env.RBR_CODIGOS,
      String(form.get("codigo") ?? "").slice(0, 100),
      ahora,
    );
    if (eventos.length === 0) {
      await registrarFallo(kv, identidad, ip);
      if (await intentosAgotados(kv, identidad, ip))
        return html(demasiados(), 429, headers);
      // The step was used up, so a new one is issued for the next try. The limit lives in the
      // counters, not in the step, so asking for a new one does not reset it.
      const handle = await crearPendiente(kv, pendiente, headers);
      return html(
        codigoPage(handle, proveedorDe(identidad), CODIGO_INVALIDO),
        400,
        headers,
      );
    }
    await guardarAlta(kv, identidad, eventos, "codigo", ahora);
    return terminar(env, pendiente.request, identidad, userId, headers);
  }

  return null;
}

const retirado = () =>
  messagePage(
    "Sin acceso",
    "Tu acceso a RBR fue retirado. Habla con el equipo central si crees que es un error.",
  );
const demasiados = () =>
  messagePage(
    "Demasiados intentos",
    "Se agotaron los intentos con código. Espera un rato y vuelve a empezar desde tu aplicación, o pide ayuda al equipo central.",
  );
