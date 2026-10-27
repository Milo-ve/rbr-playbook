import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { collectPackage, worktreeSource, type LoadedPackage } from "../../scripts/lib/mcp-package";
import { identidadGithub, identidadGoogle } from "../../scripts/lib/identidad";
import { parseAccess, principalFor } from "../access";
import { consentPage, escapeHtml, inicioPage, privacidadPage } from "../consent";
import { GITHUB, authorizeUrl, exchangeCode, s256 } from "../github";
import { handleMcp } from "../mcp";
import { getPackage, materialize, type EmbeddedPackage } from "../paquete";
import { FakeKv } from "./helpers";

const SLP = "2026-11-28-SLP";
const ACCESS = JSON.stringify({
  usuarios: { Milo: [SLP], Admin: "*", Vacio: [] },
});

const gh = identidadGithub;

describe("access list", () => {
  it("matches logins without caring about case; a key without prefix is a GitHub login", () => {
    expect(principalFor(ACCESS, gh("MILO"))).toEqual({ id: "milo", eventos: [SLP] });
    expect(principalFor(ACCESS, gh("admin"))?.eventos).toBe("*");
    expect(principalFor(ACCESS, gh("vacio"))?.eventos).toEqual([]);
  });
  it("reads prefixed keys for both providers", () => {
    const raw = JSON.stringify({ usuarios: { "github:Ana": [SLP], "google:Luis@X.com": "*" } });
    expect(principalFor(raw, gh("ana"))?.eventos).toEqual([SLP]);
    expect(principalFor(raw, identidadGoogle("luis@x.com"))?.eventos).toBe("*");
    expect(principalFor(raw, identidadGoogle("ana@x.com"))).toBeNull();
  });
  it("never uses a Google e-mail as the name it shows", () => {
    const raw = JSON.stringify({ usuarios: { "google:luis@x.com": [SLP] } });
    expect(principalFor(raw, identidadGoogle("luis@x.com"))?.id).toBe("cuenta de Google");
  });
  it("gives nothing to someone who is not listed", () => {
    expect(principalFor(ACCESS, gh("intruso"))).toBeNull();
    expect(principalFor(undefined, gh("milo"))).toBeNull();
  });
  it("denies everyone the secret would have granted when it is malformed", () => {
    const bad = ["no es json", '{"usuarios": []}', '{"usuarios": {"a": ["../x"]}}', '{"usuarios": {"a": 5}}', '{"usuarios": {"a@x.com": ["2026-11-28-SLP"]}}', '{"usuarios": {"gitlab:a": ["2026-11-28-SLP"]}}'];
    for (const b of bad) expect(principalFor(b, gh("a")), b).toBeNull();
  });
  it("rejects bad event ids when parsing", () => {
    expect(() => parseAccess('{"usuarios":{"a":["x"]}}')).toThrow(/inválidos/);
  });
  it("does not put the key in the error: it may be an e-mail", () => {
    expect(() => parseAccess('{"usuarios":{"secreta@x.com":["2026-11-28-SLP"]}}')).toThrow(/^(?!.*secreta)/);
  });
  it("is the union with what KV says", () => {
    const alta = { eventos: ["2026-12-05-CDM"], desde: "2026-11-01T00:00:00Z", via: "codigo" as const };
    expect(principalFor(ACCESS, gh("milo"), alta)?.eventos).toEqual([SLP, "2026-12-05-CDM"]);
    expect(principalFor(ACCESS, gh("vacio"), { ...alta, eventos: "*" })?.eventos).toBe("*");
    expect(principalFor(undefined, gh("nuevo"), alta)?.eventos).toEqual(["2026-12-05-CDM"]);
  });
});

describe("github", () => {
  const app = { clientId: "id", clientSecret: "sec", redirectUri: "https://w.example/callback" };
  it("builds an authorize url with PKCE and no scopes", async () => {
    const u = new URL(await authorizeUrl(app, "st", "verifier"));
    expect(u.origin + u.pathname).toBe(GITHUB.authorize);
    expect(u.searchParams.get("state")).toBe("st");
    expect(u.searchParams.get("code_challenge")).toBe(await s256("verifier"));
    expect(u.searchParams.get("scope")).toBeNull();
  });
  it("hashes the verifier as base64url (RFC 7636 test vector)", async () => {
    expect(await s256("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });
  it("returns the login and drops the GitHub token", async () => {
    const calls: string[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url === GITHUB.token) {
        expect(JSON.parse(String(init?.body)).code_verifier).toBe("v");
        return Response.json({ access_token: "t" });
      }
      expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer t");
      return Response.json({ id: 7, login: "milo", email: "no@guardar.com" });
    }) as unknown as typeof fetch;
    expect(await exchangeCode(app, "c", "v", fake)).toEqual({ id: 7, login: "milo" });
    expect(calls).toEqual([GITHUB.token, GITHUB.user]);
  });
  it("fails when GitHub refuses", async () => {
    const no = (async () => new Response("{}", { status: 400 })) as unknown as typeof fetch;
    await expect(exchangeCode(app, "c", "v", no)).rejects.toThrow(/código/);
  });
});

describe("consent page", () => {
  it("escapes everything the client chose", () => {
    const html = consentPage(
      {
        clientId: "c",
        clientName: '<script>alert("x")</script>',
        clientDomain: undefined,
        redirectUri: "https://a.example/cb",
        redirectHost: 'a.example"><img src=x>',
        redirectIsLoopback: false,
        scope: ["mcp:read"],
      },
      '"><b>h</b>',
    );
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<img src=x>");
    expect(html).not.toContain("<b>h</b>");
    expect(html).toContain("no está verificado");
    expect(escapeHtml("<&>")).toBe("&#60;&#38;&#62;");
  });
});

describe("public pages", () => {
  it("has a home page that links to the privacy policy, escaping the origin", () => {
    const html = inicioPage('https://x.example"><script>');
    expect(html).toContain('href="/privacidad"');
    expect(html).not.toContain("<script>");
  });
  it("says what is stored and escapes the contact address", () => {
    const html = privacidadPage('a@b.com"><img src=x>');
    expect(html).not.toContain("<img src=x>");
    expect(html).toMatch(/No guarda las credenciales/);
    expect(privacidadPage()).toContain("equipo central");
  });
});

describe("mcp endpoint", () => {
  let dir: string;
  let embedded: EmbeddedPackage;
  let pkg: LoadedPackage;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "rbr-worker-"));
    const res = collectPackage(worktreeSource(resolve(__dirname, "..", "..")));
    embedded = { manifest: res.manifest, files: Object.fromEntries(res.files) };
    pkg = materialize(embedded, join(dir, "p"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const rpc = (method: string, params: unknown = {}, verb = "POST") =>
    new Request("https://w.example/mcp", {
      method: verb,
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      ...(verb === "POST" ? { body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) } : {}),
    });

  const env = (access = ACCESS, kv = new FakeKv()) => ({ RBR_ACCESS: access, OAUTH_KV: kv as unknown as KVNamespace });
  const call = (name: string, args: unknown, props: object, e = env()) =>
    handleMcp(rpc("tools/call", { name, arguments: args }), e, props, pkg).then(
      (r) => r.json() as Promise<{ result: { isError?: boolean; content: { text: string }[] } }>,
    );

  it("answers tools/list for someone on the list", async () => {
    const res = await handleMcp(rpc("tools/list"), env(), { identidad: "github:milo" }, pkg);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { result: { tools: { name: string }[] } };
    expect(body.result.tools).toHaveLength(6);
  });
  it("still accepts tokens issued before Google sign-in, which carry `login`", async () => {
    const res = await handleMcp(rpc("tools/list"), env(), { login: "milo" }, pkg);
    expect(res.status).toBe(200);
  });
  it("applies the person's event grants, not the role they claim", async () => {
    const consultar = (identidad: string) => call("rbr_consultar_evento", { evento: SLP }, { identidad });
    expect((await consultar("github:milo")).result.isError).toBeUndefined();
    const denied = await consultar("github:vacio");
    expect(denied.result.isError).toBe(true);
    expect(denied.result.content[0]?.text).toMatch(/acceso/);
  });
  it("lets in someone who is only in KV, and never prints their e-mail", async () => {
    const kv = new FakeKv();
    await kv.put(
      "rbr:alta:google:luis@example.com",
      JSON.stringify({ eventos: [SLP], desde: "2026-11-01T00:00:00Z", via: "codigo" }),
    );
    const e = env('{"usuarios":{}}', kv);
    const inicio = await call("rbr_iniciar", {}, { identidad: "google:luis@example.com" }, e);
    const texto = inicio.result.content.map((c) => c.text).join("\n");
    expect(inicio.result.isError).toBeUndefined();
    expect(texto).toContain(SLP);
    expect(texto).not.toContain("luis@");
    expect(texto).not.toContain("example.com");
    const otro = await handleMcp(rpc("tools/list"), e, { identidad: "google:otra@example.com" }, pkg);
    expect(otro.status).toBe(403);
  });
  it("denies at once someone removed from the list or from KV, even with a valid token", async () => {
    expect((await handleMcp(rpc("tools/list"), env('{"usuarios":{}}'), { identidad: "github:milo" }, pkg)).status).toBe(403);
    const kv = new FakeKv();
    await kv.put("rbr:alta:github:ana", JSON.stringify({ eventos: [SLP], desde: "2026-11-01T00:00:00Z", via: "codigo" }));
    const e = env('{"usuarios":{}}', kv);
    expect((await handleMcp(rpc("tools/list"), e, { identidad: "github:ana" }, pkg)).status).toBe(200);
    await kv.delete("rbr:alta:github:ana");
    expect((await handleMcp(rpc("tools/list"), e, { identidad: "github:ana" }, pkg)).status).toBe(403);
  });
  it("denies a token with no identity or a broken one, and refuses other verbs", async () => {
    for (const props of [{}, { identidad: "gitlab:x" }, { identidad: 5 }, { login: "a@b.com" }])
      expect((await handleMcp(rpc("tools/list"), env(), props, pkg)).status, JSON.stringify(props)).toBe(403);
    expect((await handleMcp(rpc("x", {}, "GET"), env(), { identidad: "github:milo" }, pkg)).status).toBe(405);
  });
  it("writes the package again when scratch space was cleared", async () => {
    const d = join(dir, "q");
    getPackage(embedded, d);
    rmSync(d, { recursive: true, force: true });
    const again = getPackage(embedded, d);
    expect(again.docs.size).toBeGreaterThan(0);
  });
});
