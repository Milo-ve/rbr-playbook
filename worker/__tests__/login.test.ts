import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hex, normalizar, sha256 } from "../../scripts/lib/codigos";
import { identidadGithub, identidadGoogle } from "../../scripts/lib/identidad";
import {
  quitarAlta,
  leerAlta,
  LIMITES,
  PENDIENTE_TTL,
} from "../../scripts/lib/almacen";
import { resolveAccess } from "../access";
import { GITHUB } from "../github";
import { GOOGLE } from "../google";
import { manejarLogin } from "../login";
import { Jar, OTRO, SLP, entorno } from "./helpers";

const CODIGO_SLP = "K7M2-9QXP-4TBH";
const CODIGO_OTRO = "AAAA-BBBB-CCCC";
const AHORA = new Date("2026-11-01T12:00:00Z");

const codigos = async (emitidoSlp = "2026-10-26", emitidoOtro = "2026-10-26") =>
  JSON.stringify({
    [SLP]: {
      codigo: `sha256:${hex(await sha256(normalizar(CODIGO_SLP)))}`,
      emitido: emitidoSlp,
    },
    [OTRO]: { codigo: CODIGO_OTRO, emitido: emitidoOtro },
  });

/** The person the fake provider says is signed in. */
interface Perfil {
  github?: { id: number; login: string };
  google?: { sub: string; email: string; email_verified?: unknown };
}
let perfil: Perfil;
let llamadas: string[];

beforeEach(() => {
  perfil = {
    github: { id: 1, login: "alguien" },
    google: { sub: "0", email: "alguien@example.com", email_verified: true },
  };
  llamadas = [];
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    llamadas.push(url);
    if (url === GITHUB.token)
      return Response.json({ access_token: "tok-github-secreto" });
    if (url === GITHUB.user) return Response.json(perfil.github);
    if (url === GOOGLE.token)
      return Response.json({
        access_token: "tok-google-secreto",
        id_token: "idt-secreto",
      });
    if (url === GOOGLE.userinfo) return Response.json(perfil.google);
    return new Response("?", { status: 404 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const post = (
  path: string,
  fields: Record<string, string>,
  jar: Jar,
  ip = "1.1.1.1",
) =>
  new Request(`https://rbr.example${path}`, {
    method: "POST",
    headers: {
      Cookie: jar.header(),
      "CF-Connecting-IP": ip,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(fields),
  });
const get = (path: string, jar: Jar) =>
  new Request(`https://rbr.example${path}`, {
    headers: { Cookie: jar.header() },
  });

const campo = (html: string, name: string) =>
  new RegExp(`name="${name}" value="([^"]*)"`).exec(html)?.[1] ?? "";

type Entorno = ReturnType<typeof entorno>;

/** Consent → provider choice → provider → /callback. Returns the callback response and the jar. */
async function hastaCallback(
  e: Entorno,
  proveedor: "github" | "google",
  ip = "1.1.1.1",
  query = "code=c1",
) {
  const jar = new Jar();
  const run = async (req: Request) =>
    jar.update((await manejarLogin(req, e.env, AHORA))!);
  const consent = await run(
    get(
      "/authorize?client_id=app&redirect_uri=https://app.example/cb&state=cs",
      jar,
    ),
  );
  const eleccion = await run(
    post(
      "/authorize",
      { handle: campo(await consent.text(), "handle"), decision: "approve" },
      jar,
      ip,
    ),
  );
  const eleccionHtml = await eleccion.text();
  const proveedorRes = await run(
    post(
      "/proveedor",
      { handle: campo(eleccionHtml, "handle"), proveedor },
      jar,
      ip,
    ),
  );
  const state = new URL(proveedorRes.headers.get("Location")!).searchParams.get(
    "state",
  )!;
  const callback = await run(get(`/callback?${query}&state=${state}`, jar));
  return { callback, jar, run, proveedorRes, eleccionHtml };
}

const enviarCodigo = (
  run: (r: Request) => Promise<Response>,
  jar: Jar,
  html: string,
  codigo: string,
  ip = "1.1.1.1",
) => run(post("/codigo", { handle: campo(html, "handle"), codigo }, jar, ip));

describe("pantalla de elección", () => {
  it("ofrece GitHub y Google después del consentimiento y manda al proveedor elegido con PKCE", async () => {
    const e = entorno();
    const { eleccionHtml, proveedorRes } = await hastaCallback(e, "google");
    expect(eleccionHtml).toContain("Continuar con GitHub");
    expect(eleccionHtml).toContain("Continuar con Google");
    const u = new URL(proveedorRes.headers.get("Location")!);
    expect(u.origin + u.pathname).toBe(GOOGLE.authorize);
    expect(u.searchParams.get("scope")).toBe("openid email profile");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("client_id")).toBe("g-id");
  });
  it("manda a GitHub cuando se elige GitHub", async () => {
    const { proveedorRes } = await hastaCallback(entorno(), "github");
    expect(new URL(proveedorRes.headers.get("Location")!).origin).toBe(
      "https://github.com",
    );
  });
  it("esconde Google mientras no tenga credenciales", async () => {
    const e = entorno({
      GOOGLE_CLIENT_ID: undefined,
      GOOGLE_CLIENT_SECRET: undefined,
    });
    const jar = new Jar();
    const consent = await manejarLogin(
      get("/authorize?client_id=app", jar),
      e.env,
      AHORA,
    );
    const res = await manejarLogin(
      post(
        "/authorize",
        { handle: campo(await consent!.text(), "handle"), decision: "approve" },
        jar,
      ),
      e.env,
      AHORA,
    );
    const html = await res!.text();
    expect(html).toContain("GitHub");
    expect(html).not.toContain("Google");
  });
  it("no deja elegir un proveedor que no está configurado", async () => {
    const e = entorno({ GOOGLE_CLIENT_ID: undefined });
    const jar = new Jar();
    const res = await manejarLogin(
      post("/proveedor", { handle: "x".repeat(20), proveedor: "google" }, jar),
      e.env,
      AHORA,
    );
    expect(res!.status).toBe(400);
  });
});

describe("quien ya tiene acceso", () => {
  it("entra directo con un login de GitHub sin prefijo (formato anterior) y no ve la pantalla de código", async () => {
    const e = entorno({
      RBR_ACCESS: JSON.stringify({ usuarios: { Milo: [SLP] } }),
    });
    perfil.github = { id: 7, login: "milo" };
    const { callback } = await hastaCallback(e, "github");
    expect(callback.status).toBe(302);
    expect(callback.headers.get("Location")).toMatch(
      /^https:\/\/app\.example\/cb\?code=grant-1/,
    );
    expect(e.completed[0]).toMatchObject({
      userId: "github-7",
      props: { identidad: "github:milo" },
    });
  });
  it("entra directo con un correo de Google que está en RBR_ACCESS, sin importar mayúsculas", async () => {
    const e = entorno({
      RBR_ACCESS: JSON.stringify({
        usuarios: { "google:Ana@Example.com": [SLP] },
      }),
    });
    perfil.google = {
      sub: "123",
      email: "ANA@example.com",
      email_verified: true,
    };
    const { callback } = await hastaCallback(e, "google");
    expect(callback.status).toBe(302);
    expect(e.completed[0]).toMatchObject({
      userId: "google-123",
      props: { identidad: "google:ana@example.com" },
    });
  });
  it("no guarda tokens de GitHub ni de Google, ni el correo en los metadatos del permiso", async () => {
    const e = entorno({
      RBR_ACCESS: JSON.stringify({
        usuarios: { "google:ana@example.com": [SLP] },
      }),
    });
    perfil.google = {
      sub: "123",
      email: "ana@example.com",
      email_verified: true,
    };
    await hastaCallback(e, "google");
    expect(e.kv.dump()).not.toMatch(/secreto/);
    expect(JSON.stringify(e.completed[0]!.metadata)).not.toContain("ana@");
    expect(llamadas).toEqual([GOOGLE.token, GOOGLE.userinfo]);
  });
  it("devuelve a la app cuando el proveedor responde con error", async () => {
    const e = entorno();
    const { callback } = await hastaCallback(
      e,
      "google",
      "1.1.1.1",
      "error=access_denied",
    );
    expect(callback.status).toBe(302);
    expect(callback.headers.get("Location")).toContain("error=access_denied");
    expect(llamadas).toEqual([]);
  });
});

describe("identidades que no se confunden", () => {
  it("el mismo nombre en otro proveedor no hereda el acceso", async () => {
    const e = entorno({
      RBR_ACCESS: JSON.stringify({ usuarios: { milo: [SLP] } }),
      RBR_CODIGOS: await codigos(),
    });
    // `milo` in the secret is the GitHub login; a Google account whose e-mail starts with milo is someone else.
    perfil.google = {
      sub: "9",
      email: "milo@example.com",
      email_verified: true,
    };
    const { callback } = await hastaCallback(e, "google");
    expect(callback.status).toBe(200);
    expect(await callback.text()).toContain("Código de invitación");
    expect(await resolveAccess(e.env, identidadGithub("milo"))).not.toBeNull();
    expect(
      await resolveAccess(e.env, identidadGoogle("milo@example.com")),
    ).toBeNull();
  });
  it("un alta en KV de una identidad no vale para la del mismo nombre en el otro proveedor", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    perfil.github = { id: 5, login: "ana" };
    const { callback, run, jar } = await hastaCallback(e, "github");
    await enviarCodigo(run, jar, await callback.text(), CODIGO_SLP);
    expect(await resolveAccess(e.env, identidadGithub("ana"))).toMatchObject({
      eventos: [SLP],
    });
    expect(
      await resolveAccess(e.env, identidadGoogle("ana@example.com")),
    ).toBeNull();
    // and the key in KV carries the provider
    expect(await e.kv.list("rbr:alta:")).toEqual(["rbr:alta:github:ana"]);
  });
  it("rechaza una entrada de RBR_ACCESS que mezcla correo sin prefijo", async () => {
    const e = entorno({
      RBR_ACCESS: JSON.stringify({ usuarios: { "ana@example.com": [SLP] } }),
    });
    expect(
      await resolveAccess(e.env, identidadGoogle("ana@example.com")),
    ).toBeNull();
    expect(await resolveAccess(e.env, identidadGithub("ana"))).toBeNull();
  });
});

describe("correo de Google sin verificar", () => {
  for (const [nombre, valor] of [
    ["falso", false],
    ["ausente", undefined],
    ["texto", "true"],
  ] as const) {
    it(`se rechaza (email_verified ${nombre}) aunque esté en la lista y aunque traiga código`, async () => {
      const e = entorno({
        RBR_ACCESS: JSON.stringify({
          usuarios: { "google:ana@example.com": [SLP] },
        }),
        RBR_CODIGOS: await codigos(),
      });
      perfil.google = {
        sub: "1",
        email: "ana@example.com",
        email_verified: valor,
      };
      const { callback } = await hastaCallback(e, "google");
      expect(callback.status).toBe(403);
      expect(await callback.text()).toContain("sin verificar");
      expect(e.completed).toHaveLength(0);
      expect(await e.kv.list("rbr:pend:")).toEqual([]);
      expect(await e.kv.list("rbr:alta:")).toEqual([]);
    });
  }
});

describe("alta con código", () => {
  it("pide el código a quien no está en ninguna lista y, con el código bueno, guarda el alta en KV", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    perfil.google = {
      sub: "1",
      email: "Luis@Example.com",
      email_verified: true,
    };
    const { callback, run, jar } = await hastaCallback(e, "google");
    expect(callback.status).toBe(200);
    const pantalla = await callback.text();
    expect(pantalla).toContain("Código de invitación");
    expect(pantalla).not.toContain("luis@");
    expect(e.completed).toHaveLength(0);

    const ok = await enviarCodigo(run, jar, pantalla, " k7m2 9qxp-4tbh ");
    expect(ok.status).toBe(302);
    expect(ok.headers.get("Location")).toMatch(
      /^https:\/\/app\.example\/cb\?code=grant-1/,
    );
    const alta = await leerAlta(e.kv, identidadGoogle("luis@example.com"));
    expect(alta).toMatchObject({ eventos: [SLP], via: "codigo" });
    expect(alta!.desde).toBe(AHORA.toISOString());
    expect(e.completed[0]).toMatchObject({
      userId: "google-1",
      props: { identidad: "google:luis@example.com" },
    });
  });
  it("la alta final es la unión de RBR_ACCESS y KV", async () => {
    const e = entorno({
      RBR_ACCESS: JSON.stringify({
        usuarios: { "google:luis@example.com": [OTRO] },
      }),
      RBR_CODIGOS: await codigos(),
    });
    // Already on the list, so no code is asked: add the KV grant the way the admin script does.
    await e.kv.put(
      "rbr:alta:google:luis@example.com",
      JSON.stringify({
        eventos: [SLP],
        desde: AHORA.toISOString(),
        via: "codigo",
      }),
    );
    const p = await resolveAccess(e.env, identidadGoogle("luis@example.com"));
    expect([...(p!.eventos as string[])].sort()).toEqual([OTRO, SLP].sort());
    expect(p!.id).toBe("cuenta de Google");
  });
  it("un código de otro evento da solo ese evento", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    perfil.github = { id: 2, login: "ana" };
    const { callback, run, jar } = await hastaCallback(e, "github");
    await enviarCodigo(
      run,
      jar,
      await callback.text(),
      CODIGO_OTRO.toLowerCase(),
    );
    const p = await resolveAccess(e.env, identidadGithub("ana"));
    expect(p!.eventos).toEqual([OTRO]);
  });
  it("código incorrecto: mismo mensaje que uno vencido o de otro evento, y no da acceso", async () => {
    const e = entorno({
      RBR_CODIGOS: await codigos("2026-10-26", "2026-08-01"),
    }); // OTRO ya venció
    perfil.github = { id: 3, login: "ana" };
    const { callback, run, jar } = await hastaCallback(e, "github");
    const mensajes: string[] = [];
    let pantalla = await callback.text();
    for (const intento of ["NOEXISTE-1234", CODIGO_OTRO, ""]) {
      const res = await enviarCodigo(run, jar, pantalla, intento || "x");
      expect(res.status).toBe(400);
      pantalla = await res.text();
      mensajes.push(/role="alert">([^<]*)</.exec(pantalla)![1]!);
    }
    expect(new Set(mensajes).size).toBe(1);
    expect(mensajes[0]).not.toMatch(/evento|otro|SLP|CDM/i);
    expect(e.completed).toHaveLength(0);
    expect(await resolveAccess(e.env, identidadGithub("ana"))).toBeNull();
  });
  it("un código vence a los 60 días de emitido", async () => {
    // emitted 2026-09-02: day 60 is 2026-11-01 00:00Z, and AHORA is later that day
    const e = entorno({ RBR_CODIGOS: await codigos("2026-09-02") });
    perfil.github = { id: 3, login: "ana" };
    const { callback, run, jar } = await hastaCallback(e, "github");
    const res = await enviarCodigo(run, jar, await callback.text(), CODIGO_SLP);
    expect(res.status).toBe(400);
    expect(await leerAlta(e.kv, identidadGithub("ana"))).toBeNull();
  });
  it("sin RBR_CODIGOS nadie se da de alta", async () => {
    const e = entorno();
    perfil.github = { id: 3, login: "ana" };
    const { callback, run, jar } = await hastaCallback(e, "github");
    const res = await enviarCodigo(run, jar, await callback.text(), CODIGO_SLP);
    expect(res.status).toBe(400);
  });
});

describe("pasos pendientes", () => {
  it("son de un solo uso", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    perfil.github = { id: 3, login: "ana" };
    const { callback, run, jar } = await hastaCallback(e, "github");
    const pantalla = await callback.text();
    const replay = jar.clone();
    expect((await enviarCodigo(run, jar, pantalla, CODIGO_SLP)).status).toBe(
      302,
    );
    const otra = await manejarLogin(
      post(
        "/codigo",
        { handle: campo(pantalla, "handle"), codigo: CODIGO_SLP },
        replay,
      ),
      e.env,
      AHORA,
    );
    expect(otra!.status).toBe(400);
    expect(await otra!.text()).toContain("sesión caducó");
  });
  it("solo los reanuda el navegador que los inició, y otro navegador no los gasta", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    perfil.github = { id: 3, login: "ana" };
    const { callback, run, jar } = await hastaCallback(e, "github");
    const pantalla = await callback.text();
    const intruso = await manejarLogin(
      post(
        "/codigo",
        { handle: campo(pantalla, "handle"), codigo: CODIGO_SLP },
        new Jar(),
      ),
      e.env,
      AHORA,
    );
    expect(intruso!.status).toBe(400);
    expect(e.completed).toHaveLength(0);
    expect((await enviarCodigo(run, jar, pantalla, CODIGO_SLP)).status).toBe(
      302,
    );
  });
  it("caducan a los diez minutos", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    perfil.github = { id: 3, login: "ana" };
    const { callback, run, jar } = await hastaCallback(e, "github");
    e.kv.advance(PENDIENTE_TTL + 1);
    const res = await enviarCodigo(run, jar, await callback.text(), CODIGO_SLP);
    expect(res.status).toBe(400);
    expect(await leerAlta(e.kv, identidadGithub("ana"))).toBeNull();
  });
  it("la elección de proveedor también caduca y es de un solo uso", async () => {
    const e = entorno();
    const jar = new Jar();
    const run = async (req: Request) =>
      jar.update((await manejarLogin(req, e.env, AHORA))!);
    const consent = await run(get("/authorize?client_id=app", jar));
    const eleccion = await run(
      post(
        "/authorize",
        { handle: campo(await consent.text(), "handle"), decision: "approve" },
        jar,
      ),
    );
    const handle = campo(await eleccion.text(), "handle");
    const replay = jar.clone();
    expect(
      (await run(post("/proveedor", { handle, proveedor: "github" }, jar)))
        .status,
    ).toBe(302);
    const otra = await manejarLogin(
      post("/proveedor", { handle, proveedor: "github" }, replay),
      e.env,
      AHORA,
    );
    expect(otra!.status).toBe(400);
  });
});

describe("límite de intentos", () => {
  async function fallar(
    e: Entorno,
    login: string,
    id: number,
    veces: number,
    ip: string,
  ) {
    perfil.github = { id, login };
    const { callback, run, jar } = await hastaCallback(e, "github", ip);
    let pantalla = await callback.text();
    let res: Response | undefined;
    for (let i = 0; i < veces; i++) {
      res = await enviarCodigo(run, jar, pantalla, `MAL-${i}`, ip);
      if (res.status !== 400) break;
      pantalla = await res.text();
    }
    return { res, run, jar, pantalla };
  }

  it("bloquea a la identidad tras agotar sus intentos, incluso con el código bueno", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    const { res, run, jar, pantalla } = await fallar(
      e,
      "ana",
      1,
      LIMITES.identidad,
      "9.9.9.1",
    );
    expect(res!.status).toBe(429);
    // A new sign-in attempt from the same person does not reset the count.
    perfil.github = { id: 1, login: "ana" };
    const otra = await hastaCallback(e, "github", "9.9.9.2");
    const bueno = await enviarCodigo(
      otra.run,
      otra.jar,
      await otra.callback.text(),
      CODIGO_SLP,
      "9.9.9.2",
    );
    expect(bueno.status).toBe(429);
    expect(await leerAlta(e.kv, identidadGithub("ana"))).toBeNull();
    void run;
    void jar;
    void pantalla;
  });
  it("otra persona desde otra IP no se ve afectada", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    await fallar(e, "ana", 1, LIMITES.identidad, "9.9.9.1");
    perfil.github = { id: 2, login: "beto" };
    const { callback, run, jar } = await hastaCallback(e, "github", "9.9.9.2");
    expect(
      (
        await enviarCodigo(
          run,
          jar,
          await callback.text(),
          CODIGO_SLP,
          "9.9.9.2",
        )
      ).status,
    ).toBe(302);
  });
  it("bloquea a una IP que prueba con muchas identidades", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    for (let i = 0; i < 5; i++)
      await fallar(e, `persona${i}`, 100 + i, 3, "8.8.8.8");
    perfil.github = { id: 500, login: "nueva" };
    const { callback, run, jar } = await hastaCallback(e, "github", "8.8.8.8");
    const res = await enviarCodigo(
      run,
      jar,
      await callback.text(),
      CODIGO_SLP,
      "8.8.8.8",
    );
    expect(res.status).toBe(429);
    expect(await leerAlta(e.kv, identidadGithub("nueva"))).toBeNull();
  });
  it("se libera al pasar la ventana", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    await fallar(e, "ana", 1, LIMITES.identidad, "9.9.9.1");
    e.kv.advance(LIMITES.ventana + 1);
    perfil.github = { id: 1, login: "ana" };
    const { callback, run, jar } = await hastaCallback(e, "github", "9.9.9.1");
    expect(
      (
        await enviarCodigo(
          run,
          jar,
          await callback.text(),
          CODIGO_SLP,
          "9.9.9.1",
        )
      ).status,
    ).toBe(302);
  });
  it("el mensaje de bloqueo no dice si el código existe", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    const { res } = await fallar(e, "ana", 1, LIMITES.identidad, "9.9.9.1");
    expect(await res!.text()).not.toMatch(/evento|SLP|CDM|código (es|era)/i);
  });
});

describe("baja", () => {
  it("quien fue dado de baja no vuelve a entrar con el código", async () => {
    const e = entorno({ RBR_CODIGOS: await codigos() });
    perfil.github = { id: 3, login: "ana" };
    let r = await hastaCallback(e, "github");
    await enviarCodigo(r.run, r.jar, await r.callback.text(), CODIGO_SLP);
    expect(await resolveAccess(e.env, identidadGithub("ana"))).not.toBeNull();

    await quitarAlta(e.kv, identidadGithub("ana"), AHORA);
    expect(await resolveAccess(e.env, identidadGithub("ana"))).toBeNull();

    r = await hastaCallback(e, "github");
    expect(r.callback.status).toBe(403);
    expect(await r.callback.text()).toContain("retirado");
    expect(e.completed).toHaveLength(1);
  });
});

describe("registros", () => {
  it("no escriben correos ni códigos en los logs", async () => {
    const spies = (["log", "error", "warn", "info"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    try {
      const e = entorno({ RBR_CODIGOS: await codigos() });
      perfil.google = {
        sub: "1",
        email: "secreta.persona@example.com",
        email_verified: true,
      };
      const { callback, run, jar } = await hastaCallback(e, "google");
      await enviarCodigo(
        run,
        jar,
        await callback.text(),
        "CODIGO-INCORRECTO-77",
      );
      perfil.google = {
        sub: "2",
        email: "otra.secreta@example.com",
        email_verified: false,
      };
      await hastaCallback(e, "google");
      const e2 = entorno({
        RBR_CODIGOS: '{"2026-11-28-SLP": {"codigo":"EL-CODIGO-VIVO"}}',
        RBR_ACCESS: "{roto",
      });
      perfil.google = {
        sub: "3",
        email: "tercera.secreta@example.com",
        email_verified: true,
      };
      const r = await hastaCallback(e2, "google");
      await enviarCodigo(
        r.run,
        r.jar,
        await r.callback.text(),
        "EL-CODIGO-VIVO",
      );
      const logs = spies
        .flatMap((s) => s.mock.calls)
        .flat()
        .map(String)
        .join("\n");
      for (const secreto of [
        "secreta",
        "CODIGO-INCORRECTO",
        "EL-CODIGO-VIVO",
        "K7M2",
      ])
        expect(logs).not.toContain(secreto);
      expect(logs).toContain("entrada inválida");
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });
});
