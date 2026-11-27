import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { FakeKv } from "../../scripts/__tests__/fake-kv";
import {
  leerAporte,
  leerVeces,
  limpiar,
  limpiarLink,
  resumir,
  tipoVideo,
  validar,
  type Aporte,
} from "../aporte";
import { bytesUsados, parseRange } from "../almacen";
import { estadoCupo, finalizarReserva, olvidar, reservar } from "../cupo";
import type { Env } from "../env";
import { manejar } from "../index";
import { escapeHtml, tarjeta } from "../paginas";

/** The slice of R2 the wall uses, in memory. */
class FakeR2 {
  store = new Map<string, { bytes: Uint8Array; contentType?: string }>();
  private obj(key: string, bytes: Uint8Array, contentType?: string) {
    return {
      key,
      etag: createHash("sha256").update(bytes).digest("hex"),
      size: bytes.length,
      httpMetadata: contentType ? { contentType } : {},
      body: new Response(new Uint8Array(bytes)).body,
      text: async () => new TextDecoder().decode(bytes),
    };
  }
  async put(
    key: string,
    value: ReadableStream | string | Blob,
    opts?: {
      httpMetadata?: { contentType?: string };
      onlyIf?: { etagMatches?: string; etagDoesNotMatch?: string };
    },
  ) {
    const bytes =
      typeof value === "string"
        ? new TextEncoder().encode(value)
        : new Uint8Array(await new Response(value).arrayBuffer());
    const previo = this.store.get(key);
    const etag = previo ? this.obj(key, previo.bytes).etag : null;
    if (opts?.onlyIf?.etagDoesNotMatch === "*" && previo) return null;
    if (opts?.onlyIf?.etagMatches && opts.onlyIf.etagMatches !== etag)
      return null;
    this.store.set(key, {
      bytes,
      contentType: opts?.httpMetadata?.contentType,
    });
    return this.obj(key, bytes, opts?.httpMetadata?.contentType);
  }
  async head(key: string) {
    const e = this.store.get(key);
    return e ? this.obj(key, e.bytes, e.contentType) : null;
  }
  async get(
    key: string,
    opts?: { range?: { offset: number; length: number } },
  ) {
    const e = this.store.get(key);
    if (!e) return null;
    const bytes = opts?.range
      ? e.bytes.slice(opts.range.offset, opts.range.offset + opts.range.length)
      : e.bytes;
    return this.obj(key, bytes, e.contentType);
  }
  async delete(keys: string | string[]) {
    for (const k of Array.isArray(keys) ? keys : [keys]) this.store.delete(k);
  }
  async list({ prefix = "" }: { prefix?: string } = {}) {
    return {
      objects: [...this.store.entries()]
        .filter(([k]) => k.startsWith(prefix))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, v]) => ({ key, size: v.bytes.length })),
      truncated: false,
    };
  }
}

const BASE = "https://muro.test";
let r2: FakeR2;
let kv: FakeKv;
let env: Env;

beforeEach(() => {
  r2 = new FakeR2();
  kv = new FakeKv();
  env = {
    MURO_R2: r2 as unknown as R2Bucket,
    MURO_KV: kv as unknown as KVNamespace,
    MURO_ADMIN: "clave-de-prueba",
  };
  // No test reaches the network: a link's preview finds every site down unless a test says otherwise.
  vi.stubGlobal("fetch", async () => {
    throw new Error("sin red en los tests");
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const pedir = (path: string, init?: RequestInit) =>
  manejar(new Request(`${BASE}${path}`, init), env);
const enviar = (body: unknown, ip = "1.1.1.1") =>
  pedir("/api/aporte", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
    body: JSON.stringify(body),
  });
const subirVideo = (bytes: Uint8Array, tipo = "video/mp4", ip = "1.1.1.1") =>
  pedir("/api/video", {
    method: "POST",
    headers: {
      "Content-Type": tipo,
      "Content-Length": String(bytes.length),
      "CF-Connecting-IP": ip,
    },
    body: new Uint8Array(bytes),
  });

async function cookieAdmin(): Promise<string> {
  const r = await pedir("/admin/login", {
    method: "POST",
    headers: { Origin: BASE },
    body: new URLSearchParams({ password: "clave-de-prueba" }),
  });
  expect(r.status).toBe(303);
  return r.headers.get("Set-Cookie")!.split(";")[0]!;
}
async function moderar(cookie: string, id: string, accion: string) {
  return pedir("/admin/accion", {
    method: "POST",
    headers: { Cookie: cookie, Origin: BASE },
    body: new URLSearchParams({ id, accion }),
  });
}
const unicoAporte = async () => {
  const k = [...r2.store.keys()].find((k) => k.startsWith("aportes/"))!;
  return leerAporte(await (await r2.get(k))!.text())!;
};

describe("validation", () => {
  it("asks for consent before anything else", () => {
    expect(validar({ texto: "hola" })).toMatchObject({
      ok: false,
      error: expect.stringContaining("permiso"),
    });
  });
  it("needs at least a text, a link or a video", () => {
    expect(validar({ consentimiento: true, nombre: "Ana" }).ok).toBe(false);
    expect(validar({ consentimiento: true, link: "miapp.com" }).ok).toBe(true);
  });
  it("keeps only https links and adds the scheme when it is missing", () => {
    expect(limpiarLink("miapp.com/demo")).toEqual({
      link: "https://miapp.com/demo",
    });
    expect(limpiarLink("http://miapp.com")).toHaveProperty("error");
    expect(limpiarLink("javascript:alert(1)")).toHaveProperty("error");
    expect(limpiarLink("")).toEqual({ link: "" });
  });
  it("cuts long texts and drops control characters, keeping line breaks in the story", () => {
    expect([...limpiar("a".repeat(700), 600, true)].length).toBe(600);
    expect(limpiar("uno\u0000\n\n\n\ndos", 100, true)).toBe("uno\n\ndos");
    expect(limpiar("Ana\nLuisa", 60)).toBe("AnaLuisa");
  });
  it("ignores unknown types and keeps the exact number of times someone went", () => {
    const v = validar({
      consentimiento: true,
      texto: "x",
      tipos: ["idea", "hack", "idea"],
      veces: "7",
    });
    expect(v.ok && v.campos.tipos).toEqual(["idea"]);
    expect(v.ok && v.campos.veces).toBe(7);
  });
  it("reads attendance as a whole number from 1 to 99, and the old 5+ answers as 5", () => {
    expect(leerVeces("12")).toBe(12);
    expect(leerVeces(6)).toBe(6);
    expect(leerVeces("5+")).toBe(5);
    for (const malo of ["0", "100", "2.5", "-3", "seis", "", null, 7.5])
      expect(leerVeces(malo)).toBeNull();
  });
  it("accepts only video content types", () => {
    expect(tipoVideo("video/webm;codecs=vp9,opus")).toBe("video/webm");
    expect(tipoVideo("video/quicktime")).toBe("video/quicktime");
    expect(tipoVideo("text/html")).toBeNull();
    expect(tipoVideo(null)).toBeNull();
  });
});

describe("totals", () => {
  const base: Omit<Aporte, "id" | "ciudad" | "veces"> = {
    creado: "2026-11-27T00:00:00Z",
    estado: "aprobado",
    tipos: [],
    texto: "",
    link: "",
    nombre: "",
    primera: "",
    fotos: [],
  };
  it("counts cities without caring about accents or case, and adds up attendance", () => {
    const aportes: Aporte[] = [
      {
        ...base,
        id: "a".repeat(32),
        ciudad: "San Luis Potosí",
        veces: 2,
        video: "video/mp4",
      },
      { ...base, id: "b".repeat(32), ciudad: "san luis potosi", veces: 7 },
      { ...base, id: "c".repeat(32), ciudad: "", veces: null },
    ];
    expect(resumir(aportes)).toEqual({
      aportes: 3,
      ciudades: 1,
      videos: 1,
      asistencias: 9,
    });
  });
});

describe("byte ranges", () => {
  it("reads the forms Safari sends", () => {
    expect(parseRange(null, 100)).toBeNull();
    expect(parseRange("bytes=0-1", 100)).toEqual({ offset: 0, length: 2 });
    expect(parseRange("bytes=10-", 100)).toEqual({ offset: 10, length: 90 });
    expect(parseRange("bytes=-20", 100)).toEqual({ offset: 80, length: 20 });
    expect(parseRange("bytes=50-500", 100)).toEqual({ offset: 50, length: 50 });
    expect(parseRange("bytes=200-", 100)).toBe("invalido");
    expect(parseRange("bytes=0-1,5-6", 100)).toBe("invalido");
  });
});

describe("the wall", () => {
  it("stores a new aporte as pending and keeps it off the wall", async () => {
    const r = await enviar({
      consentimiento: true,
      texto: "Aquí conocí a mi socia",
      nombre: "Ana",
      ciudad: "Guadalajara",
      veces: "3",
    });
    expect(r.status).toBe(201);
    const a = await unicoAporte();
    expect(a).toMatchObject({ estado: "pendiente", nombre: "Ana", veces: 3 });
    const muro = await (await pedir("/muro")).text();
    expect(muro).not.toContain("mi socia");
    expect(
      (await (await pedir("/api/muro")).json()) as { aportes: unknown[] },
    ).toMatchObject({ aportes: [] });
  });

  it("shows it once it is approved, and hides it again when taken off", async () => {
    await enviar({
      consentimiento: true,
      texto: "Lancé mi app en RBR",
      ciudad: "CDMX",
    });
    const a = await unicoAporte();
    const cookie = await cookieAdmin();
    expect((await moderar(cookie, a.id, "aprobar")).status).toBe(303);
    const muro = await (await pedir("/muro")).text();
    expect(muro).toContain("Lancé mi app en RBR");
    expect(await (await pedir("/muro?presentar")).text()).toContain(
      "Lancé mi app en RBR",
    );
    await moderar(cookie, a.id, "pendiente");
    expect(await (await pedir("/muro")).text()).not.toContain(
      "Lancé mi app en RBR",
    );
  });

  it("opens the projector and the wall with RBR's figures and every city by name", async () => {
    const proyector = await (await pedir("/muro?presentar")).text();
    const muro = await (await pedir("/muro")).text();
    for (const pagina of [proyector, muro]) {
      expect(pagina).toContain("+1,800");
      expect(pagina).toContain("+750");
      expect(pagina).toContain("Buenos Aires");
      expect(pagina).toContain("San Luis Potosí");
    }
    expect(proyector).toContain("10 ciudades, 5 países.");
    expect(proyector).toContain(
      '<a class="boton" href="/muro">← Volver al muro</a>',
    );
  });

  it("does not store the IP or any contact field", async () => {
    await enviar(
      {
        consentimiento: true,
        texto: "hola",
        telefono: "4441234567",
        correo: "x@y.com",
      },
      "9.9.9.9",
    );
    const todo =
      JSON.stringify(
        [...r2.store.values()].map((v) => new TextDecoder().decode(v.bytes)),
      ) + kv.dump();
    expect(todo).not.toContain("9.9.9.9");
    expect(todo).not.toContain("4441234567");
    expect(todo).not.toContain("x@y.com");
  });

  it("escapes what people write", () => {
    const card = tarjeta({
      id: "a".repeat(32),
      tipos: [],
      texto: "<script>x</script>",
      link: "",
      nombre: "<b>",
      ciudad: "",
      primera: "",
      veces: null,
      video: false,
      fotos: [],
      vista: null,
    });
    expect(card).not.toContain("<script>x");
    expect(card).toContain(escapeHtml("<script>x</script>"));
  });

  it("puts a brake on one connection sending too many", async () => {
    for (let i = 0; i < 10; i++)
      expect(
        (await enviar({ consentimiento: true, texto: `n${i}` }, "2.2.2.2"))
          .status,
      ).toBe(201);
    expect(
      (await enviar({ consentimiento: true, texto: "una más" }, "2.2.2.2"))
        .status,
    ).toBe(429);
    expect(
      (await enviar({ consentimiento: true, texto: "otra persona" }, "3.3.3.3"))
        .status,
    ).toBe(201);
    kv.advance(3601);
    expect(
      (
        await enviar(
          { consentimiento: true, texto: "ya pasó la hora" },
          "2.2.2.2",
        )
      ).status,
    ).toBe(201);
  });
});

describe("videos", () => {
  const bytes = new Uint8Array(Array.from({ length: 1000 }, (_, i) => i % 256));

  it("refuses something that is not a video, or too big", async () => {
    expect((await subirVideo(bytes, "text/html")).status).toBe(415);
    const r = await pedir("/api/video", {
      method: "POST",
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(200 * 1024 * 1024),
      },
      body: new Uint8Array(bytes),
    });
    expect(r.status).toBe(413);
  });

  it("serves a video only after its aporte is approved, with byte ranges", async () => {
    const { videoId } = (await (await subirVideo(bytes)).json()) as {
      videoId: string;
    };
    expect((await enviar({ consentimiento: true, videoId })).status).toBe(201);
    expect((await pedir(`/v/${videoId}`)).status).toBe(404);

    const cookie = await cookieAdmin();
    expect(
      (await pedir(`/v/${videoId}`, { headers: { Cookie: cookie } })).status,
    ).toBe(200);
    await moderar(cookie, videoId, "aprobar");

    const parcial = await pedir(`/v/${videoId}`, {
      headers: { Range: "bytes=0-1" },
    });
    expect(parcial.status).toBe(206);
    expect(parcial.headers.get("Content-Range")).toBe("bytes 0-1/1000");
    expect(new Uint8Array(await parcial.arrayBuffer())).toEqual(
      new Uint8Array([0, 1]),
    );
    expect((await pedir(`/v/${videoId}`)).headers.get("Content-Type")).toBe(
      "video/mp4",
    );
  });

  it("will not attach the same video to two aportes, nor an id that was never uploaded", async () => {
    const { videoId } = (await (await subirVideo(bytes)).json()) as {
      videoId: string;
    };
    expect((await enviar({ consentimiento: true, videoId })).status).toBe(201);
    expect((await enviar({ consentimiento: true, videoId })).status).toBe(400);
    expect(
      (await enviar({ consentimiento: true, videoId: "f".repeat(32) })).status,
    ).toBe(400);
  });

  it("deleting an aporte also deletes its video", async () => {
    const { videoId } = (await (await subirVideo(bytes)).json()) as {
      videoId: string;
    };
    await enviar({ consentimiento: true, videoId });
    await moderar(await cookieAdmin(), videoId, "borrar");
    expect(
      [...r2.store.keys()].filter((k) => !k.startsWith("control/")),
    ).toEqual([]);
  });
});

describe("moderation access", () => {
  it("shows the login, not the queue, without the cookie", async () => {
    await enviar({ consentimiento: true, texto: "secreto pendiente" });
    const r = await pedir("/admin");
    expect(r.status).toBe(401);
    expect(await r.text()).not.toContain("secreto pendiente");
  });
  it("refuses actions without the cookie, or from another site", async () => {
    await enviar({ consentimiento: true, texto: "x" });
    const a = await unicoAporte();
    expect((await moderar("muro_admin=falsa", a.id, "aprobar")).status).toBe(
      403,
    );
    const cookie = await cookieAdmin();
    const ajeno = await pedir("/admin/accion", {
      method: "POST",
      headers: { Cookie: cookie, Origin: "https://otro.sitio" },
      body: new URLSearchParams({ id: a.id, accion: "aprobar" }),
    });
    expect(ajeno.status).toBe(403);
    expect((await unicoAporte()).estado).toBe("pendiente");
  });
  it("rejects a wrong password and stays closed when the secret is missing", async () => {
    const mal = await pedir("/admin/login", {
      method: "POST",
      body: new URLSearchParams({ password: "no" }),
    });
    expect(mal.status).toBe(401);
    env.MURO_ADMIN = undefined;
    expect(
      (await pedir("/admin", { headers: { Cookie: "muro_admin=" } })).status,
    ).toBe(401);
  });
  it("lets the admin fix spelling without changing state, date or media", async () => {
    await enviar({
      consentimiento: true,
      texto: "Construi unnsisteka",
      nombre: "Sebas",
      ciudad: "Queretaro",
      veces: "1",
    });
    const antes = await unicoAporte();
    const cookie = await cookieAdmin();
    await moderar(cookie, antes.id, "aprobar");
    const editar = (campos: Record<string, string>, c = cookie) =>
      pedir("/admin/accion", {
        method: "POST",
        headers: { Cookie: c, Origin: BASE },
        body: new URLSearchParams({
          id: antes.id,
          accion: "editar",
          ...campos,
        }),
      });
    const r = await editar({
      texto: "Construí un sistema",
      nombre: "Sebas",
      ciudad: "Querétaro",
      primera: "",
      veces: "2",
      link: "",
    });
    expect(r.status).toBe(303);
    expect(r.headers.get("Location")).toBe(`/admin#a-${antes.id}`);
    const despues = await unicoAporte();
    expect(despues).toMatchObject({
      texto: "Construí un sistema",
      ciudad: "Querétaro",
      veces: 2,
      estado: "aprobado",
      creado: antes.creado,
    });
    expect(await (await pedir("/muro")).text()).toContain(
      "Construí un sistema",
    );

    expect((await editar({ texto: "", link: "" })).status).toBe(400);
    expect((await editar({ texto: "x", link: "ftp://algo" })).status).toBe(400);
    expect(
      (await editar({ texto: "hackeado" }, "muro_admin=falsa")).status,
    ).toBe(403);
    expect((await unicoAporte()).texto).toBe("Construí un sistema");
  });
  it("shows an edit form with the current values, escaped", async () => {
    await enviar({
      consentimiento: true,
      texto: 'dice "hola" <b>',
      ciudad: "SLP",
    });
    const html = await (
      await pedir("/admin", { headers: { Cookie: await cookieAdmin() } })
    ).text();
    expect(html).toContain('<summary class="boton">Editar</summary>');
    expect(html).toContain("dice &#34;hola&#34; &#60;b&#62;</textarea>");
    expect(html).toContain('name="ciudad" value="SLP"');
  });
  it("lists the queue for the admin", async () => {
    await enviar({ consentimiento: true, texto: "por revisar aquí" });
    const r = await pedir("/admin", {
      headers: { Cookie: await cookieAdmin() },
    });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("por revisar aquí");
  });
});

describe("photos", () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
  const subirFoto = (bytes: Uint8Array, tipo = "image/jpeg", ip = "1.1.1.1") =>
    pedir("/api/foto", {
      method: "POST",
      headers: {
        "Content-Type": tipo,
        "Content-Length": String(bytes.length),
        "CF-Connecting-IP": ip,
      },
      body: new Uint8Array(bytes),
    });
  const idFoto = async () =>
    ((await (await subirFoto(jpg)).json()) as { fotoId: string }).fotoId;

  it("accepts JPG, PNG and WebP, and refuses SVG and anything too big", async () => {
    expect((await subirFoto(jpg)).status).toBe(201);
    expect((await subirFoto(jpg, "image/png")).status).toBe(201);
    expect((await subirFoto(jpg, "image/svg+xml")).status).toBe(415);
    const grande = await pedir("/api/foto", {
      method: "POST",
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(11 * 1024 * 1024),
      },
      body: jpg,
    });
    expect(grande.status).toBe(413);
  });

  it("an aporte can be only photos, and they show only once it is approved", async () => {
    const [f1, f2] = [await idFoto(), await idFoto()];
    expect(
      (await enviar({ consentimiento: true, fotoIds: [f1, f2] })).status,
    ).toBe(201);
    const a = await unicoAporte();
    expect(a.fotos).toEqual([f1, f2]);
    expect((await pedir(`/f/${f1}`)).status).toBe(404);
    expect(await (await pedir("/muro")).text()).not.toContain(f1);

    const cookie = await cookieAdmin();
    expect(
      (await pedir(`/f/${f1}`, { headers: { Cookie: cookie } })).status,
    ).toBe(200);
    await moderar(cookie, a.id, "aprobar");
    const r = await pedir(`/f/${f1}`);
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("image/jpeg");
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(jpg);
    expect(await (await pedir("/muro")).text()).toContain(`/f/${f2}`);
  });

  it("will not let two aportes share a photo, take an unknown id or more than four", async () => {
    const f = await idFoto();
    expect((await enviar({ consentimiento: true, fotoIds: [f] })).status).toBe(
      201,
    );
    expect(
      (await enviar({ consentimiento: true, texto: "x", fotoIds: [f] })).status,
    ).toBe(400);
    expect(
      (
        await enviar({
          consentimiento: true,
          texto: "x",
          fotoIds: ["e".repeat(32)],
        })
      ).status,
    ).toBe(400);
    const cinco = await Promise.all([1, 2, 3, 4, 5].map(() => idFoto()));
    expect(
      (await enviar({ consentimiento: true, fotoIds: cinco })).status,
    ).toBe(400);
  });

  it("deleting an aporte deletes its photos and their claims; loose photos can be deleted alone", async () => {
    const f = await idFoto();
    const suelta = await idFoto();
    await enviar({ consentimiento: true, fotoIds: [f] });
    const cookie = await cookieAdmin();
    expect(
      await (await pedir("/admin", { headers: { Cookie: cookie } })).text(),
    ).toContain(`/f/${suelta}`);
    expect((await moderar(cookie, f, "borrar-foto")).status).toBe(409);
    await moderar(cookie, (await unicoAporte()).id, "borrar");
    await moderar(cookie, suelta, "borrar-foto");
    expect(
      [...r2.store.keys()].filter((k) => !k.startsWith("control/")),
    ).toEqual([]);
  });
});

describe("storage cap", () => {
  const kb = (n: number) => new Uint8Array(n * 1024);
  const subirFoto = (bytes: Uint8Array) =>
    pedir("/api/foto", {
      method: "POST",
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes.length),
      },
      body: new Uint8Array(bytes),
    });

  beforeEach(() => {
    // Small budget so the test can fill it: warn from 3 KB, close at 5 KB.
    env.CUPO_AVISO_BYTES = String(3 * 1024);
    env.CUPO_TOPE_BYTES = String(5 * 1024);
  });

  it("shows usage to the admin and warns once past the warning line", async () => {
    const cookie = await cookieAdmin();
    let admin = await (
      await pedir("/admin", { headers: { Cookie: cookie } })
    ).text();
    expect(admin).toContain('class="cupo ok"');
    expect((await subirFoto(kb(4))).status).toBe(201);
    admin = await (
      await pedir("/admin", { headers: { Cookie: cookie } })
    ).text();
    expect(admin).toContain('class="cupo aviso"');
  });

  it("stops taking files that would pass the cap, closes the form's media, and keeps text open", async () => {
    expect((await subirFoto(kb(4))).status).toBe(201);
    expect((await subirFoto(kb(2))).status).toBe(507);
    expect((await subirVideo(kb(2))).status).toBe(507);
    // The accounting record also consumes space; simulate a bucket at the exact ceiling.
    await r2.put(
      "relleno",
      new Blob([new Uint8Array(5 * 1024 - (await bytesUsados(env.MURO_R2)))]),
    );
    olvidar(env);
    const form = await (await pedir("/")).text();
    expect(form).toContain("ya no recibe videos ni fotos");
    expect(
      (await enviar({ consentimiento: true, texto: "solo texto" })).status,
    ).toBe(201);
    const admin = await (
      await pedir("/admin", { headers: { Cookie: await cookieAdmin() } })
    ).text();
    expect(admin).toContain('class="cupo lleno"');
  });

  it("frees room when the admin deletes a loose file", async () => {
    const { fotoId } = (await (await subirFoto(kb(4))).json()) as {
      fotoId: string;
    };
    expect((await subirFoto(kb(2))).status).toBe(507);
    await moderar(await cookieAdmin(), fotoId, "borrar-foto");
    expect((await subirFoto(kb(1))).status).toBe(201);
  });

  it("warns exactly at the threshold and counts every page of the bucket", async () => {
    await r2.put("existente", new Blob([kb(3)]));
    expect((await estadoCupo(env, true)).nivel).toBe("aviso");
    const original = r2.list.bind(r2);
    let llamadas = 0;
    r2.list = async () => {
      llamadas++;
      return llamadas === 1
        ? {
            objects: [{ key: "a", size: 2000 }],
            truncated: true,
            cursor: "siguiente",
          }
        : { objects: [{ key: "b", size: 1500 }], truncated: false };
    };
    expect(await bytesUsados(env.MURO_R2)).toBe(3500);
    expect(llamadas).toBe(2);
    r2.list = original;
  });

  it("reserves room across concurrent photos and videos, including different Worker instances", async () => {
    const otroEnv = { ...env };
    const video = manejar(
      new Request(`${BASE}/api/video`, {
        method: "POST",
        headers: {
          "Content-Type": "video/mp4",
          "Content-Length": String(3 * 1024),
        },
        body: kb(3),
      }),
      otroEnv,
    );
    const resultados = await Promise.all([subirFoto(kb(3)), video]);
    expect(resultados.map((r) => r.status).sort()).toEqual([201, 507]);
    expect(await bytesUsados(env.MURO_R2)).toBeLessThanOrEqual(5 * 1024);
    expect(
      JSON.parse(await (await r2.get("control/cupo.json"))!.text()).pendientes,
    ).toEqual({});
  });

  it("rejects false sizes before writing photos or videos", async () => {
    for (const [ruta, tipo] of [
      ["foto", "image/jpeg"],
      ["video", "video/mp4"],
    ]) {
      for (const largo of [1, 4096]) {
        expect(
          (
            await pedir(`/api/${ruta}`, {
              method: "POST",
              headers: {
                "Content-Type": tipo!,
                "Content-Length": String(largo),
              },
              body: kb(2),
            })
          ).status,
        ).toBe(400);
      }
    }
    expect(r2.store.size).toBe(0);
  });

  it("retries a conflicting conditional write without losing another upload's reservation", async () => {
    const original = r2.put.bind(r2);
    let conflictos = 0;
    r2.put = async (key, value, opts) => {
      if (key === "control/cupo.json" && opts?.onlyIf && conflictos++ === 0)
        return null;
      return original(key, value, opts);
    };
    const id = await reservar(env, 1024);
    expect(id).toBeTypeOf("string");
    expect(conflictos).toBe(2);
    await finalizarReserva(env, id!);
  });

  it("keeps the reservation after an ambiguous storage failure", async () => {
    const original = r2.put.bind(r2);
    r2.put = async (key, value, opts) => {
      if (key.startsWith("fotos/")) throw new Error("R2 desconectado");
      return original(key, value, opts);
    };
    await expect(subirFoto(kb(3))).rejects.toThrow("R2 desconectado");
    r2.put = original;
    expect((await subirFoto(kb(3))).status).toBe(507);
  });
});

describe("link previews", () => {
  const png = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(80).fill(7),
  ]);
  /** A tiny web: one page with sharing tags and its image. Records every address asked for. */
  const pedidas: string[] = [];
  const web = (paginas: Record<string, Response | (() => Response)>) =>
    vi.stubGlobal("fetch", async (url: string) => {
      pedidas.push(String(url));
      const r = paginas[String(url)];
      if (!r) return new Response("no", { status: 404 });
      return typeof r === "function" ? r() : r.clone();
    });
  const pagina = (head: string) => () =>
    new Response(`<html><head>${head}</head><body>hola</body></html>`, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  const imagen = () =>
    new Response(new Uint8Array(png), {
      headers: { "Content-Type": "image/png" },
    });
  beforeEach(() => {
    pedidas.length = 0;
  });

  it("keeps the page's image and title with the aporte, and shows them only once approved", async () => {
    web({
      "https://miapp.dev/": pagina(
        `<title>Otro</title><meta property="og:title" content="Mi App &amp; más"><meta property="og:image" content="/og.png"><meta name="description" content="Agenda para tianguis">`,
      ),
      "https://miapp.dev/og.png": imagen,
    });
    await enviar({ consentimiento: true, texto: "Mi app", link: "miapp.dev" });
    const a = await unicoAporte();
    expect(a.vista).toMatchObject({
      link: "https://miapp.dev/",
      titulo: "Mi App & más",
      descripcion: "Agenda para tianguis",
      sitio: "miapp.dev",
      imagen: "image/png",
    });
    expect(r2.store.has(`vistas/${a.id}`)).toBe(true);
    expect((await pedir(`/p/${a.id}`)).status).toBe(404);
    expect(await (await pedir("/muro")).text()).not.toContain(`/p/${a.id}`);

    const cookie = await cookieAdmin();
    await moderar(cookie, a.id, "aprobar");
    const muro = await (await pedir("/muro")).text();
    expect(muro).toContain(`/p/${a.id}?v=${a.vista!.version}`);
    expect(muro).toContain("Mi App &#38; más");
    const img = await pedir(`/p/${a.id}`);
    expect(img.status).toBe(200);
    expect(img.headers.get("Content-Type")).toBe("image/png");
    expect(await (await pedir("/muro?presentar")).text()).toContain(
      `/p/${a.id}?v=`,
    );
  });

  it("uses GitHub's card for a repository when the page gives no image", async () => {
    web({
      "https://opengraph.githubassets.com/rbr/milo/tianguis": imagen,
    });
    await enviar({
      consentimiento: true,
      link: "https://github.com/milo/tianguis",
    });
    const a = await unicoAporte();
    expect(a.vista).toMatchObject({ titulo: "milo/tianguis", imagen: "image/png" });
  });

  it("keeps a title-only preview when the site offers no image, and the wall still shows the address", async () => {
    web({ "https://sinimagen.mx/": pagina(`<title>Sin imagen</title>`) });
    await enviar({ consentimiento: true, link: "https://sinimagen.mx" });
    const a = await unicoAporte();
    expect(a.vista).toMatchObject({ titulo: "Sin imagen" });
    expect(a.vista!.imagen).toBeUndefined();
    expect(r2.store.has(`vistas/${a.id}`)).toBe(false);
    const cookie = await cookieAdmin();
    await moderar(cookie, a.id, "aprobar");
    const muro = await (await pedir("/muro")).text();
    expect(muro).toContain("Sin imagen");
    expect(muro).toContain("sinimagen.mx ↗");
  });

  it("a site that is down never stops the aporte from arriving", async () => {
    const r = await enviar({ consentimiento: true, link: "https://caido.mx" });
    expect(r.status).toBe(201);
    const a = await unicoAporte();
    expect(a.link).toBe("https://caido.mx/");
    expect(a.vista?.imagen).toBeUndefined();
  });

  it("refuses an image that is not one of the four photo types, whatever the server says", async () => {
    web({
      "https://svg.mx/": pagina(`<meta property="og:image" content="https://svg.mx/x.svg">`),
      "https://svg.mx/x.svg": () =>
        new Response('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'.padEnd(200), {
          headers: { "Content-Type": "image/png" },
        }),
    });
    await enviar({ consentimiento: true, link: "https://svg.mx" });
    const a = await unicoAporte();
    expect(a.vista?.imagen).toBeUndefined();
    expect(r2.store.has(`vistas/${a.id}`)).toBe(false);
  });

  it("makes a new preview when the admin changes the link, and drops it when the link is removed", async () => {
    web({
      "https://uno.mx/": pagina(`<meta property="og:title" content="Uno"><meta property="og:image" content="https://uno.mx/a.png">`),
      "https://uno.mx/a.png": imagen,
      "https://dos.mx/": pagina(`<meta property="og:title" content="Dos">`),
    });
    await enviar({ consentimiento: true, texto: "x", link: "https://uno.mx" });
    const a = await unicoAporte();
    const cookie = await cookieAdmin();
    const editarLink = (link: string) =>
      pedir("/admin/accion", {
        method: "POST",
        headers: { Cookie: cookie, Origin: BASE },
        body: new URLSearchParams({ id: a.id, accion: "editar", texto: "x", link }),
      });
    await editarLink("https://dos.mx");
    let b = await unicoAporte();
    expect(b.vista).toMatchObject({ link: "https://dos.mx/", titulo: "Dos" });
    expect(r2.store.has(`vistas/${a.id}`)).toBe(false);
    await editarLink("");
    b = await unicoAporte();
    expect(b.vista).toBeUndefined();
  });

  it("lets the admin take an image off without it coming back on approval, and deletes it with the aporte", async () => {
    web({
      "https://uno.mx/": pagina(`<meta property="og:image" content="https://uno.mx/a.png">`),
      "https://uno.mx/a.png": imagen,
    });
    await enviar({ consentimiento: true, link: "https://uno.mx" });
    const a = await unicoAporte();
    const cookie = await cookieAdmin();
    await moderar(cookie, a.id, "quitar-vista");
    expect(r2.store.has(`vistas/${a.id}`)).toBe(false);
    pedidas.length = 0;
    await moderar(cookie, a.id, "aprobar");
    expect(pedidas).toEqual([]);
    expect((await unicoAporte()).vista?.imagen).toBeUndefined();

    await moderar(cookie, a.id, "vista");
    expect(r2.store.has(`vistas/${a.id}`)).toBe(true);
    await moderar(cookie, a.id, "borrar");
    expect([...r2.store.keys()].filter((k) => !k.startsWith("control/"))).toEqual([]);
  });

  it("fills in previews for aportes approved before previews existed when the wall is opened", async () => {
    web({
      "https://antes.mx/": pagina(`<meta property="og:title" content="Antes"><meta property="og:image" content="https://antes.mx/a.png">`),
      "https://antes.mx/a.png": imagen,
    });
    const ids = ["c", "d", "e", "f"].map((c) => c.repeat(32));
    for (const id of ids)
      await r2.put(
        `aportes/${id}.json`,
        JSON.stringify({
          id,
          creado: new Date().toISOString(),
          estado: "aprobado",
          tipos: [],
          texto: "",
          link: "https://antes.mx/",
          nombre: "",
          ciudad: "",
          primera: "",
          veces: null,
          fotos: [],
        }),
      );
    // A few per visit: three now, the fourth on the next visit.
    await pedir("/api/muro");
    const conImagen = () => ids.filter((id) => r2.store.has(`vistas/${id}`)).length;
    expect(conImagen()).toBe(3);
    await pedir("/muro");
    expect(conImagen()).toBe(4);
    const muro = await (await pedir("/muro")).text();
    for (const id of ids) expect(muro).toContain(`/p/${id}?v=`);
    // Nothing left to do: later visits do not visit the site again.
    pedidas.length = 0;
    await pedir("/muro?presentar");
    expect(pedidas).toEqual([]);
  });

  it("makes the preview on approval for an aporte that arrived before previews existed", async () => {
    web({
      "https://viejo.mx/": pagina(`<meta property="og:image" content="https://viejo.mx/a.png">`),
      "https://viejo.mx/a.png": imagen,
    });
    const viejo: Aporte = {
      id: "b".repeat(32),
      creado: new Date().toISOString(),
      estado: "pendiente",
      tipos: [],
      texto: "",
      link: "https://viejo.mx/",
      nombre: "",
      ciudad: "",
      primera: "",
      veces: null,
      fotos: [],
    };
    await r2.put(`aportes/${viejo.id}.json`, JSON.stringify(viejo));
    await moderar(await cookieAdmin(), viejo.id, "aprobar");
    expect((await pedir(`/p/${viejo.id}`)).status).toBe(200);
  });
});
