import {
  editar,
  ID,
  LIMITES,
  nuevoId,
  resumir,
  tipoFoto,
  tipoVideo,
  validar,
  type Aporte,
  type Estado,
} from "./aporte";
import {
  claveAporte,
  claveDueno,
  claveFoto,
  clavesDeAporte,
  claveVideo,
  claveVista,
  duenoDeFoto,
  fotosHuerfanas,
  guardarAporte,
  listarAportes,
  obtenerAporte,
  servirFoto,
  servirImagen,
  servirVideo,
  videosHuerfanos,
} from "./almacen";
import { estadoCupo, guardarArchivo, olvidar } from "./cupo";
import type { Env } from "./env";
import { capturarConNavegador, crearVista, vistaVigente } from "./vista";
import {
  adminPage,
  formPage,
  html,
  loginPage,
  mensajePage,
  muroPage,
  presentarPage,
  privacidadPage,
  publico,
} from "./paginas";
import {
  cookieSalir,
  cookieSesion,
  esAdmin,
  excedeLimite,
  ipDe,
  passwordCorrecto,
} from "./seguridad";

export type { Env } from "./env";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });

const redirigir = (location: string, headers?: HeadersInit) => {
  const h = new Headers(headers);
  h.set("Location", location);
  return new Response(null, { status: 303, headers: h });
};

/** Admin forms come from our own pages; SameSite=Strict already covers this, the check is a second lock. */
const mismoOrigen = (request: Request) => {
  const origen = request.headers.get("Origin");
  return origen === null || origen === new URL(request.url).origin;
};

const MAX_JSON = 20_000;

type Contexto = Pick<ExecutionContext, "waitUntil">;

/**
 * Work that may take seconds (visiting a link) runs after the response when the runtime allows it;
 * without a context (tests), it runs before. Its failure never reaches the person.
 */
async function despues(ctx: Contexto | undefined, tarea: () => Promise<unknown>) {
  const p = tarea().catch((error) =>
    console.error("muro vista", error instanceof Error ? error.message : "error"),
  );
  if (ctx) ctx.waitUntil(p);
  else await p;
}

/**
 * Builds or rebuilds the preview of an aporte's link. The record is read again before writing, so a
 * decision taken in /admin meanwhile is kept, and a link changed meanwhile is not given a stale preview.
 */
export async function actualizarVista(env: Env, id: string): Promise<void> {
  const inicial = await obtenerAporte(env.MURO_R2, id);
  if (!inicial?.link) return;
  const link = inicial.link;
  const navegador = env.BROWSER;
  const r = await crearVista(link, {
    fetch: fetch.bind(globalThis),
    capturar: navegador
      ? (url) => capturarConNavegador(navegador, url)
      : undefined,
  });
  if ((await obtenerAporte(env.MURO_R2, id))?.link !== link) return;
  let imagen: string | undefined;
  if (
    r.imagen &&
    (await guardarArchivo(
      env,
      claveVista(id),
      new Blob([new Uint8Array(r.imagen.bytes)]),
      r.imagen.tipo,
    ))
  )
    imagen = r.imagen.tipo;
  else await env.MURO_R2.delete(claveVista(id));
  const actual = await obtenerAporte(env.MURO_R2, id);
  if (!actual || actual.link !== link) {
    if (!actual) await env.MURO_R2.delete(claveVista(id));
    return;
  }
  await guardarAporte(env.MURO_R2, {
    ...actual,
    vista: {
      ...r.vista,
      ...(imagen ? { imagen } : {}),
      version: nuevoId().slice(0, 12),
    },
  });
}

/** Bound the actual bytes, even if a client sends a false Content-Length. */
async function leerArchivo(
  request: Request,
  largo: number,
): Promise<Blob | null> {
  const reader = request.body!.getReader();
  const partes: ArrayBuffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > largo) {
      await reader.cancel();
      return null;
    }
    partes.push(new Uint8Array(value).buffer);
  }
  return total === largo ? new Blob(partes) : null;
}

async function recibirVideo(request: Request, env: Env): Promise<Response> {
  if (await excedeLimite(env.MURO_KV, "video", ipDe(request)))
    return json(
      {
        error:
          "Llegaron muchos videos desde tu conexión. Espera un rato e intenta de nuevo.",
      },
      429,
    );
  const tipo = tipoVideo(request.headers.get("Content-Type"));
  if (!tipo)
    return json(
      {
        error:
          "Ese archivo no es un video que podamos recibir (mp4, mov o webm).",
      },
      415,
    );
  const largo = Number(request.headers.get("Content-Length") ?? "");
  if (!Number.isSafeInteger(largo) || largo <= 0)
    return json({ error: "No llegó el video. Intenta otra vez." }, 411);
  if (largo > LIMITES.video)
    return json(
      {
        error:
          "El video pesa más de 25 MB. Grábalo con «Grabar aquí»: sale ligero.",
      },
      413,
    );
  if (!request.body)
    return json({ error: "No llegó el video. Intenta otra vez." }, 400);
  const cuerpo = await leerArchivo(request, largo);
  if (!cuerpo)
    return json(
      { error: "El tamaño del video no coincide. Intenta otra vez." },
      400,
    );
  const id = nuevoId();
  if (!(await guardarArchivo(env, claveVideo(id), cuerpo, tipo)))
    return json(
      {
        error:
          "El muro ya no recibe videos ni fotos por ahora. Puedes enviar tu texto o tu link.",
      },
      507,
    );
  return json({ videoId: id }, 201);
}

async function recibirFoto(request: Request, env: Env): Promise<Response> {
  if (await excedeLimite(env.MURO_KV, "foto", ipDe(request)))
    return json(
      {
        error:
          "Llegaron muchas fotos desde tu conexión. Espera un rato e intenta de nuevo.",
      },
      429,
    );
  const tipo = tipoFoto(request.headers.get("Content-Type"));
  if (!tipo)
    return json(
      {
        error:
          "Esa foto no está en un formato que podamos recibir (JPG, PNG o WebP).",
      },
      415,
    );
  const largo = Number(request.headers.get("Content-Length") ?? "");
  if (!Number.isSafeInteger(largo) || largo <= 0)
    return json({ error: "No llegó la foto. Intenta otra vez." }, 411);
  if (largo > LIMITES.foto)
    return json({ error: "La foto pesa más de 3 MB." }, 413);
  if (!request.body)
    return json({ error: "No llegó la foto. Intenta otra vez." }, 400);
  const cuerpo = await leerArchivo(request, largo);
  if (!cuerpo)
    return json(
      { error: "El tamaño de la foto no coincide. Intenta otra vez." },
      400,
    );
  const id = nuevoId();
  if (!(await guardarArchivo(env, claveFoto(id), cuerpo, tipo)))
    return json(
      {
        error:
          "El muro ya no recibe videos ni fotos por ahora. Puedes enviar tu texto o tu link.",
      },
      507,
    );
  return json({ fotoId: id }, 201);
}

async function recibirAporte(
  request: Request,
  env: Env,
  ctx?: Contexto,
): Promise<Response> {
  if (await excedeLimite(env.MURO_KV, "aporte", ipDe(request)))
    return json(
      {
        error:
          "Llegaron muchos aportes desde tu conexión. Espera un rato e intenta de nuevo.",
      },
      429,
    );
  const texto = await request.text();
  if (texto.length > MAX_JSON)
    return json({ error: "El formulario es demasiado largo." }, 413);
  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    return json({ error: "No llegó el formulario. Intenta de nuevo." }, 400);
  }
  const v = validar(cuerpo);
  if (!v.ok) return json({ error: v.error }, 400);

  let video: string | undefined;
  if (v.videoId) {
    const [head, existente] = await Promise.all([
      env.MURO_R2.head(claveVideo(v.videoId)),
      env.MURO_R2.head(claveAporte(v.videoId)),
    ]);
    if (!head || existente)
      return json(
        {
          error:
            "El video no se subió bien. Vuelve a grabarlo o elígelo otra vez.",
        },
        400,
      );
    video = head.httpMetadata?.contentType ?? "video/mp4";
  }
  // Every photo must exist and belong to nobody yet.
  const revisadas = await Promise.all(
    v.fotoIds.map(
      async (f) =>
        Boolean(await env.MURO_R2.head(claveFoto(f))) &&
        !(await env.MURO_R2.head(claveDueno(f))),
    ),
  );
  if (revisadas.some((ok) => !ok))
    return json(
      { error: "Las fotos no se subieron bien. Elígelas otra vez." },
      400,
    );

  const aporte: Aporte = {
    id: v.videoId ?? nuevoId(),
    creado: new Date().toISOString(),
    estado: "pendiente",
    ...v.campos,
    ...(video ? { video } : {}),
    fotos: v.fotoIds,
  };
  await Promise.all(
    v.fotoIds.map((f) => env.MURO_R2.put(claveDueno(f), aporte.id)),
  );
  await guardarAporte(env.MURO_R2, aporte);
  // Made now, not on approval, so the moderator sees the image before it reaches the wall.
  if (aporte.link) await despues(ctx, () => actualizarVista(env, aporte.id));
  return json({ ok: true }, 201);
}

/** When this Worker instance last tried each aporte's preview, so visits do not repeat the work. */
const intentos = new Map<string, number>();
/** Previews started per visit; Browser Rendering's free plan runs 3 browsers at once. */
export const VISTAS_POR_VISITA = 3;
const REINTENTO_MS = 10 * 60_000;

/**
 * Fills in previews that are missing: aportes sent before previews existed, or whose preview was
 * cut short. Runs after the response, a few per visit, so the wall fills itself as people open it.
 * A link that fails gets a preview without image and is not tried again on its own.
 */
async function completarVistas(
  env: Env,
  aportes: Aporte[],
  ctx?: Contexto,
): Promise<void> {
  const ahora = Date.now();
  const faltan = aportes
    .filter(
      (a) =>
        a.link &&
        !vistaVigente(a) &&
        ahora - (intentos.get(a.id) ?? 0) > REINTENTO_MS,
    )
    .slice(0, VISTAS_POR_VISITA);
  if (!faltan.length) return;
  for (const a of faltan) intentos.set(a.id, ahora);
  await despues(ctx, () =>
    Promise.all(faltan.map((a) => actualizarVista(env, a.id).catch(() => {}))),
  );
}

async function aprobados(env: Env, ctx?: Contexto) {
  const lista = (await listarAportes(env.MURO_R2)).filter(
    (a) => a.estado === "aprobado",
  );
  await completarVistas(env, lista, ctx);
  return { aportes: lista.map(publico), resumen: resumir(lista) };
}

async function moderar(
  request: Request,
  env: Env,
  ctx?: Contexto,
): Promise<Response> {
  if (!mismoOrigen(request) || !(await esAdmin(request, env.MURO_ADMIN)))
    return new Response("Prohibido", { status: 403 });
  const form = await request.formData();
  const id = String(form.get("id") ?? "");
  const accion = String(form.get("accion") ?? "");
  if (!ID.test(id)) return new Response("Aporte no válido", { status: 400 });

  if (accion === "borrar-video") {
    if (await env.MURO_R2.head(claveAporte(id)))
      return new Response("Ese video tiene aporte: bórralo desde el aporte.", {
        status: 409,
      });
    await env.MURO_R2.delete(claveVideo(id));
    olvidar(env);
    return redirigir("/admin");
  }
  if (accion === "borrar-foto") {
    if (await env.MURO_R2.head(claveDueno(id)))
      return new Response("Esa foto tiene aporte: bórrala desde el aporte.", {
        status: 409,
      });
    await env.MURO_R2.delete(claveFoto(id));
    olvidar(env);
    return redirigir("/admin");
  }
  const aporte = await obtenerAporte(env.MURO_R2, id);
  if (!aporte) return redirigir("/admin");
  if (accion === "borrar") {
    await env.MURO_R2.delete(clavesDeAporte(aporte));
    olvidar(env);
    return redirigir("/admin");
  }
  if (accion === "editar") {
    const campos = Object.fromEntries(
      ["texto", "link", "nombre", "ciudad", "primera", "veces"].map((k) => [
        k,
        form.get(k) ?? "",
      ]),
    );
    const r = editar(aporte, campos);
    if (!r.ok)
      return new Response(r.error, {
        status: 400,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    if (r.aporte.link === aporte.link) {
      await guardarAporte(env.MURO_R2, r.aporte);
    } else if (!r.aporte.link) {
      const { vista: _, ...sinVista } = r.aporte;
      await guardarAporte(env.MURO_R2, sinVista);
      await env.MURO_R2.delete(claveVista(id));
      olvidar(env);
    } else {
      await guardarAporte(env.MURO_R2, r.aporte);
      await despues(ctx, () => actualizarVista(env, id));
    }
    return redirigir(`/admin#a-${id}`);
  }
  if (accion === "vista") {
    // The admin asked and waits: a retry after a site was down, or an aporte from before previews.
    await actualizarVista(env, id);
    return redirigir(`/admin#a-${id}`);
  }
  if (accion === "quitar-vista") {
    // An image the moderator does not want projected. The title stays; approving will not bring it back.
    const vista = vistaVigente(aporte);
    if (vista) {
      const { imagen: _, ...sinImagen } = vista;
      await guardarAporte(env.MURO_R2, { ...aporte, vista: sinImagen });
      await env.MURO_R2.delete(claveVista(id));
      olvidar(env);
    }
    return redirigir(`/admin#a-${id}`);
  }
  const estados: Record<string, Estado> = {
    aprobar: "aprobado",
    rechazar: "rechazado",
    pendiente: "pendiente",
  };
  const estado = estados[accion];
  if (!estado) return new Response("Acción no válida", { status: 400 });
  await guardarAporte(env.MURO_R2, { ...aporte, estado });
  if (estado === "aprobado" && aporte.link && !vistaVigente(aporte))
    await despues(ctx, () => actualizarVista(env, id));
  return redirigir(`/admin#a-${id}`);
}

async function entrar(request: Request, env: Env): Promise<Response> {
  if (!mismoOrigen(request)) return new Response("Prohibido", { status: 403 });
  if (!env.MURO_ADMIN)
    return html(
      loginPage(
        "La moderación no está configurada (falta el secreto MURO_ADMIN).",
      ),
      503,
    );
  if (await excedeLimite(env.MURO_KV, "login", ipDe(request)))
    return html(loginPage("Demasiados intentos. Espera media hora."), 429);
  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  if (!(await passwordCorrecto(password, env.MURO_ADMIN)))
    return html(loginPage("Contraseña incorrecta."), 401);
  return redirigir("/admin", {
    "Set-Cookie": await cookieSesion(env.MURO_ADMIN),
  });
}

export async function manejar(
  request: Request,
  env: Env,
  ctx?: Contexto,
): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  const m = request.method;

  if (m === "GET" && pathname === "/")
    return html(formPage((await estadoCupo(env)).nivel !== "lleno"));
  if (m === "GET" && pathname === "/privacidad") return html(privacidadPage());
  if (m === "POST" && pathname === "/api/video")
    return recibirVideo(request, env);
  if (m === "POST" && pathname === "/api/foto")
    return recibirFoto(request, env);
  if (m === "POST" && pathname === "/api/aporte")
    return recibirAporte(request, env, ctx);

  if (m === "GET" && (pathname === "/muro" || pathname === "/muro/")) {
    const { aportes } = await aprobados(env, ctx);
    return html(
      url.searchParams.has("presentar")
        ? presentarPage(aportes)
        : muroPage(aportes),
    );
  }
  if (m === "GET" && pathname === "/api/muro")
    return json(await aprobados(env, ctx));

  const video = /^\/v\/([0-9a-f]{32})$/.exec(pathname);
  if (video && (m === "GET" || m === "HEAD")) {
    const id = video[1]!;
    const admin = await esAdmin(request, env.MURO_ADMIN);
    if (!admin && (await obtenerAporte(env.MURO_R2, id))?.estado !== "aprobado")
      return new Response("No encontrado", { status: 404 });
    return servirVideo(env.MURO_R2, id, request);
  }

  const foto = /^\/f\/([0-9a-f]{32})$/.exec(pathname);
  if (foto && m === "GET") {
    const fotoId = foto[1]!;
    if (!(await esAdmin(request, env.MURO_ADMIN))) {
      const dueno = await duenoDeFoto(env.MURO_R2, fotoId);
      if (
        !dueno ||
        (await obtenerAporte(env.MURO_R2, dueno))?.estado !== "aprobado"
      )
        return new Response("No encontrado", { status: 404 });
    }
    return servirFoto(env.MURO_R2, fotoId);
  }

  const vista = /^\/p\/([0-9a-f]{32})$/.exec(pathname);
  if (vista && m === "GET") {
    const id = vista[1]!;
    if (!(await esAdmin(request, env.MURO_ADMIN))) {
      const a = await obtenerAporte(env.MURO_R2, id);
      if (a?.estado !== "aprobado" || !vistaVigente(a)?.imagen)
        return new Response("No encontrado", { status: 404 });
    }
    return servirImagen(env.MURO_R2, claveVista(id));
  }

  if (m === "GET" && pathname === "/admin") {
    if (!(await esAdmin(request, env.MURO_ADMIN)))
      return html(loginPage(), 401);
    const [aportes, videos, fotos, cupo] = await Promise.all([
      listarAportes(env.MURO_R2),
      videosHuerfanos(env.MURO_R2),
      fotosHuerfanas(env.MURO_R2),
      estadoCupo(env, true),
    ]);
    // Pending ones too, so the moderator sees the image before approving.
    await completarVistas(env, aportes, ctx);
    return html(adminPage(aportes, videos, fotos, cupo));
  }
  if (m === "POST" && pathname === "/admin/login") return entrar(request, env);
  if (m === "POST" && pathname === "/admin/salir")
    return redirigir("/admin", { "Set-Cookie": cookieSalir });
  if (m === "POST" && pathname === "/admin/accion")
    return moderar(request, env, ctx);

  return html(mensajePage("No encontrado", "Esta página no existe."), 404);
}

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    try {
      return await manejar(request, env, ctx);
    } catch (error) {
      console.error("muro", error instanceof Error ? error.message : "error");
      const quiereJson = new URL(request.url).pathname.startsWith("/api/");
      return quiereJson
        ? json(
            {
              error:
                "Algo falló de nuestro lado. Intenta de nuevo en un momento.",
            },
            500,
          )
        : html(
            mensajePage("Algo falló", "Intenta de nuevo en un momento."),
            500,
          );
    }
  },
} satisfies ExportedHandler<Env>;
