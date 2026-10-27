import type {
  AuthRequest,
  OAuthHelpers,
} from "@cloudflare/workers-oauth-provider";
import { FakeKv } from "../../scripts/__tests__/fake-kv";
import type { Env } from "../env";

/** The part of the OAuth library the login flow touches, with its single-use and binding rules. */
export function fakeOauth() {
  let n = 0;
  const consents = new Map<string, AuthRequest>();
  const upstreams = new Map<string, { request: AuthRequest; data: unknown }>();
  const completed: {
    userId: string;
    props: unknown;
    metadata: unknown;
    request: AuthRequest;
  }[] = [];
  const oauth = {
    async parseAuthRequest(req: Request): Promise<AuthRequest> {
      const q = new URL(req.url).searchParams;
      return {
        responseType: "code",
        clientId: q.get("client_id") ?? "cliente",
        redirectUri: q.get("redirect_uri") ?? "https://app.example/cb",
        scope: [],
        state: q.get("state") ?? "",
      };
    },
    async describeConsent() {
      return {
        clientId: "cliente",
        clientName: "App de prueba",
        clientDomain: undefined,
        redirectUri: "https://app.example/cb",
        redirectHost: "app.example",
        redirectIsLoopback: false,
        scope: ["mcp:read"],
      };
    },
    async beginConsent(auth: AuthRequest) {
      const handle = `consent-${++n}`;
      consents.set(handle, auth);
      return { handle, headers: new Headers() };
    },
    async approveConsent(_req: Request, handle: string) {
      const request = consents.get(handle);
      if (!request) throw new Error("consent expired");
      consents.delete(handle);
      return {
        request,
        headers: new Headers({ "Set-Cookie": "__Host-consent=; Max-Age=0" }),
      };
    },
    async denyConsent() {
      return {
        headers: new Headers({
          Location: "https://app.example/cb?error=access_denied",
        }),
      };
    },
    async beginUpstream(
      request: AuthRequest,
      options?: { data?: unknown; headers?: Headers },
    ) {
      const state = `state-${++n}`;
      upstreams.set(state, { request, data: options?.data });
      return { state, headers: new Headers(options?.headers) };
    },
    async finishUpstream(req: Request) {
      const state = new URL(req.url).searchParams.get("state") ?? "";
      const found = upstreams.get(state);
      if (!found) throw new Error("state unknown or used");
      upstreams.delete(state);
      return { ...found, headers: new Headers() };
    },
    async completeAuthorization(o: {
      request: AuthRequest;
      userId: string;
      props: unknown;
      metadata: unknown;
    }) {
      // The real library refuses these; the fake must too.
      if (!o.userId || o.userId.includes(":")) throw new TypeError('userId must be a non-empty string without ":"');
      completed.push({
        userId: o.userId,
        props: o.props,
        metadata: o.metadata,
        request: o.request,
      });
      return {
        redirectTo: `${o.request.redirectUri}?code=grant-${completed.length}&state=${o.request.state}`,
      };
    },
  };
  return { oauth: oauth as unknown as OAuthHelpers, completed };
}

/** What a browser would send back: the cookies a response set, minus the ones it cleared. */
export class Jar {
  private cookies = new Map<string, string>();
  update(res: Response) {
    for (const c of res.headers.getSetCookie()) {
      const [pair = ""] = c.split(";");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i);
      const value = pair.slice(i + 1);
      if (/Max-Age=0/i.test(c) || !value) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return res;
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  clone() {
    const j = new Jar();
    j.cookies = new Map(this.cookies);
    return j;
  }
}

export { FakeKv };
export const SLP = "2026-11-28-SLP";
export const OTRO = "2026-12-05-CDM";

export function entorno(extra: Partial<Env> = {}) {
  const kv = new FakeKv();
  const { oauth, completed } = fakeOauth();
  const env = {
    OAUTH_KV: kv as unknown as KVNamespace,
    OAUTH_PROVIDER: oauth,
    PUBLIC_URL: "https://rbr.example",
    GITHUB_CLIENT_ID: "gh-id",
    GITHUB_CLIENT_SECRET: "gh-secret",
    GOOGLE_CLIENT_ID: "g-id",
    GOOGLE_CLIENT_SECRET: "g-secret",
    RBR_ACCESS: JSON.stringify({ usuarios: {} }),
    ...extra,
  } as Env;
  return { env, kv, completed };
}
