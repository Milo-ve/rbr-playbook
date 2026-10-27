import { describe, expect, it, vi } from "vitest";
import { agregar, codigoNuevo, listar, parseEventos, quitar, wranglerKv } from "../lib/acceso";
import { leerAlta, estaDeBaja } from "../lib/almacen";
import {
  VIGENCIA_DIAS,
  eventosPorCodigo,
  generarCodigo,
  hex,
  iguales,
  normalizar,
  parseCodigos,
  sha256,
} from "../lib/codigos";
import { identidadGithub, identidadGoogle, parseIdentidad, proveedorDe } from "../lib/identidad";
import { FakeKv } from "./fake-kv";

const SLP = "2026-11-28-SLP";
const deps = (kv = new FakeKv()) => ({ kv, ahora: () => new Date("2026-11-01T00:00:00Z") });

describe("identidades", () => {
  it("lleva el proveedor en la clave y normaliza", () => {
    expect(identidadGithub(" Milo ")).toBe("github:milo");
    expect(identidadGoogle("Ana@Example.COM")).toBe("google:ana@example.com");
    expect(parseIdentidad("Milo")).toBe("github:milo");
    expect(parseIdentidad("GOOGLE:ana@x.com")).toBe("google:ana@x.com");
    expect(proveedorDe(parseIdentidad("google:ana@x.com"))).toBe("google");
  });
  it("no confunde un correo con un login", () => {
    expect(() => parseIdentidad("ana@x.com")).toThrow();
    expect(() => parseIdentidad("github:ana@x.com")).toThrow();
    expect(() => parseIdentidad("google:ana")).toThrow();
    expect(() => parseIdentidad("gitlab:ana")).toThrow(/desconocido/);
    expect(identidadGithub("milo")).not.toBe(identidadGoogle("milo@x.com"));
  });
});

describe("códigos", () => {
  const emitido = "2026-10-26";
  const raw = async () =>
    JSON.stringify({
      [SLP]: { codigo: `sha256:${hex(await sha256(normalizar("K7M2-9QXP-4TBH")))}`, emitido },
      "2026-12-05-CDM": { codigo: "Plano 123", emitido },
    });

  it("acepta código en claro o con hash, sin importar mayúsculas, espacios ni guiones", async () => {
    const ahora = new Date("2026-11-01T00:00:00Z");
    expect(await eventosPorCodigo(await raw(), "k7m2 9qxp 4tbh", ahora)).toEqual([SLP]);
    expect(await eventosPorCodigo(await raw(), "PLANO-123", ahora)).toEqual(["2026-12-05-CDM"]);
    expect(await eventosPorCodigo(await raw(), "otro", ahora)).toEqual([]);
    expect(await eventosPorCodigo(await raw(), "", ahora)).toEqual([]);
  });
  it(`caduca a los ${VIGENCIA_DIAS} días exactos de la fecha de emisión`, async () => {
    const limite = Date.parse(`${emitido}T00:00:00Z`) + VIGENCIA_DIAS * 86_400_000;
    expect(await eventosPorCodigo(await raw(), "k7m29qxp4tbh", new Date(limite - 1))).toEqual([SLP]);
    expect(await eventosPorCodigo(await raw(), "k7m29qxp4tbh", new Date(limite))).toEqual([]);
  });
  it("omite entradas sin fecha o mal formadas en lugar de abrirlas, y no registra el código", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const entradas = await parseCodigos(
        JSON.stringify({ [SLP]: "SOLO-TEXTO-SECRETO", "2026-12-05-CDM": { codigo: "x", emitido: "ayer" }, malo: { codigo: "x", emitido } }),
      );
      expect(entradas).toEqual([]);
      expect(err.mock.calls.flat().join(" ")).not.toContain("SECRETO");
      expect(await parseCodigos("{roto")).toEqual([]);
      expect(await parseCodigos(undefined)).toEqual([]);
    } finally {
      err.mockRestore();
    }
  });
  it("compara en tiempo que no depende de dónde difieren", () => {
    const a = new Uint8Array(32).fill(1);
    const b = new Uint8Array(32).fill(1);
    expect(iguales(a, b)).toBe(true);
    b[31] = 2;
    expect(iguales(a, b)).toBe(false);
    b[31] = 1;
    b[0] = 2;
    expect(iguales(a, b)).toBe(false);
    expect(iguales(a, a.slice(0, 31))).toBe(false);
  });
  it("genera códigos legibles y distintos", () => {
    const c = generarCodigo();
    expect(c).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(c).not.toMatch(/[ILOU01]/);
    expect(generarCodigo()).not.toBe(c);
  });
  it("codigo nuevo: el secreto lleva solo el hash y la fecha, y el código nuevo funciona", async () => {
    const c = await codigoNuevo(SLP, new Date("2026-11-01T10:00:00Z"));
    expect(c.secreto).not.toContain(c.codigo);
    expect(JSON.parse(c.secreto)[SLP].emitido).toBe("2026-11-01");
    expect(await eventosPorCodigo(c.secreto, c.codigo.toLowerCase(), new Date("2026-11-02T00:00:00Z"))).toEqual([SLP]);
    await expect(codigoNuevo("x", new Date())).rejects.toThrow();
  });
});

describe("mcp:acceso", () => {
  it("agrega, lista y quita; quitar bloquea el código y agregar lo vuelve a abrir", async () => {
    const d = deps();
    await agregar(d, "Ana", SLP);
    await agregar(d, "google:Luis@X.com", "*");
    expect((await listar(d.kv)).map((f) => [f.identidad, f.eventos, f.via])).toEqual([
      ["github:ana", [SLP], "manual"],
      ["google:luis@x.com", "*", "manual"],
    ]);
    expect(await quitar(d, "ana")).toBe(true);
    expect(await leerAlta(d.kv, identidadGithub("ana"))).toBeNull();
    expect(await estaDeBaja(d.kv, identidadGithub("ana"))).toBe(true);
    expect(await quitar(d, "nadie")).toBe(false);
    await agregar(d, "ana", SLP);
    expect(await estaDeBaja(d.kv, identidadGithub("ana"))).toBe(false);
  });
  it("agregar suma eventos a los que ya había", async () => {
    const d = deps();
    await agregar(d, "ana", SLP);
    await agregar(d, "ana", "2026-12-05-CDM");
    expect((await leerAlta(d.kv, identidadGithub("ana")))!.eventos).toEqual([SLP, "2026-12-05-CDM"]);
  });
  it("rechaza eventos e identidades inválidos", async () => {
    expect(() => parseEventos("slp")).toThrow();
    expect(() => parseEventos("")).toThrow();
    expect(parseEventos(`${SLP}, 2026-12-05-CDM`)).toEqual([SLP, "2026-12-05-CDM"]);
    await expect(agregar(deps(), "ana@x.com", SLP)).rejects.toThrow();
  });
  it("habla con wrangler kv, remoto por defecto y local si se pide", async () => {
    const llamadas: string[][] = [];
    const run = (args: string[]) => {
      llamadas.push(args);
      return args[2] === "list" ? '[{"name":"rbr:alta:github:ana"}]' : "Value not found";
    };
    const remoto = wranglerKv({ config: "c.jsonc", binding: "OAUTH_KV", local: false }, run);
    expect(await remoto.list("rbr:alta:")).toEqual(["rbr:alta:github:ana"]);
    expect(await remoto.get("k")).toBeNull();
    await remoto.put("k", "v");
    await remoto.delete("k");
    expect(llamadas.every((a) => a.includes("--remote") && !a.includes("--local"))).toBe(true);
    const local = wranglerKv({ config: "c.jsonc", binding: "OAUTH_KV", local: true, persistTo: "/tmp/x" }, run);
    await local.put("k", "v");
    expect(llamadas.at(-1)).toEqual(["kv", "key", "put", "k", "v", "--binding", "OAUTH_KV", "--config", "c.jsonc", "--local", "--persist-to", "/tmp/x"]);
  });
});
