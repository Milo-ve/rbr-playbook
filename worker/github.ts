/** GitHub as the identity step: it only tells us who the person is. */

export interface GithubUrls {
  authorize: string;
  token: string;
  user: string;
}

export const GITHUB: GithubUrls = {
  authorize: "https://github.com/login/oauth/authorize",
  token: "https://github.com/login/oauth/access_token",
  user: "https://api.github.com/user",
};

export interface GithubApp {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Only `wrangler dev` points these elsewhere (see index.ts); production uses GITHUB. */
  urls?: GithubUrls;
}

export interface GithubUser {
  id: number;
  login: string;
}

type Fetch = typeof fetch;

export async function s256(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function authorizeUrl(app: GithubApp, state: string, verifier: string): Promise<string> {
  const url = new URL((app.urls ?? GITHUB).authorize);
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("redirect_uri", app.redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", await s256(verifier));
  url.searchParams.set("code_challenge_method", "S256");
  // No scopes: the public profile is enough to learn the login.
  return url.toString();
}

/** Trades the code for the signed-in person. The GitHub token is used once and dropped. */
export async function exchangeCode(
  app: GithubApp,
  code: string,
  verifier: string,
  doFetch: Fetch = fetch,
): Promise<GithubUser> {
  const tokenRes = await doFetch((app.urls ?? GITHUB).token, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: app.clientId,
      client_secret: app.clientSecret,
      code,
      redirect_uri: app.redirectUri,
      code_verifier: verifier,
    }),
  });
  const token = (await tokenRes.json().catch(() => null)) as { access_token?: string } | null;
  if (!tokenRes.ok || !token?.access_token) throw new Error("GitHub no aceptó el código");

  const userRes = await doFetch((app.urls ?? GITHUB).user, {
    headers: {
      Authorization: `Bearer ${token.access_token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "rbr-mcp",
    },
  });
  const user = (await userRes.json().catch(() => null)) as Partial<GithubUser> | null;
  if (!userRes.ok || typeof user?.login !== "string" || typeof user.id !== "number")
    throw new Error("GitHub no devolvió el usuario");
  return { id: user.id, login: user.login };
}
