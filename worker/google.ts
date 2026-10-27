import { s256 } from "./github";

/** Google as the second identity step (OIDC, authorization code + PKCE). Same rule as GitHub: it only says who. */

export interface GoogleUrls {
  authorize: string;
  token: string;
  userinfo: string;
}

export const GOOGLE: GoogleUrls = {
  authorize: "https://accounts.google.com/o/oauth2/v2/auth",
  token: "https://oauth2.googleapis.com/token",
  userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
};

export interface GoogleApp {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Only `wrangler dev` points these elsewhere (see index.ts); production uses GOOGLE. */
  urls?: GoogleUrls;
}

export interface GoogleUser {
  /** Google's stable account id; the e-mail can change. */
  sub: string;
  email: string;
}

/** The account's e-mail is not confirmed, so it proves nothing about who owns it. */
export class CorreoNoVerificado extends Error {}

type Fetch = typeof fetch;

export async function authorizeUrl(
  app: GoogleApp,
  state: string,
  verifier: string,
): Promise<string> {
  const url = new URL((app.urls ?? GOOGLE).authorize);
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("redirect_uri", app.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", await s256(verifier));
  url.searchParams.set("code_challenge_method", "S256");
  // Offer the account chooser so someone with several accounts picks the one they signed up with.
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

/**
 * Trades the code for the signed-in person. The e-mail comes from userinfo with the access token
 * and must be verified. The Google token is used once and dropped; no refresh token is asked for.
 */
export async function exchangeCode(
  app: GoogleApp,
  code: string,
  verifier: string,
  doFetch: Fetch = fetch,
): Promise<GoogleUser> {
  const urls = app.urls ?? GOOGLE;
  const tokenRes = await doFetch(urls.token, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: app.clientId,
      client_secret: app.clientSecret,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
      redirect_uri: app.redirectUri,
    }),
  });
  const token = (await tokenRes.json().catch(() => null)) as {
    access_token?: string;
  } | null;
  if (!tokenRes.ok || !token?.access_token)
    throw new Error("Google no aceptó el código");

  const userRes = await doFetch(urls.userinfo, {
    headers: {
      Authorization: `Bearer ${token.access_token}`,
      Accept: "application/json",
    },
  });
  const user = (await userRes.json().catch(() => null)) as {
    sub?: unknown;
    email?: unknown;
    email_verified?: unknown;
  } | null;
  if (
    !userRes.ok ||
    typeof user?.sub !== "string" ||
    typeof user.email !== "string" ||
    !user.email
  )
    throw new Error("Google no devolvió el usuario");
  if (user.email_verified !== true)
    throw new CorreoNoVerificado("Correo de Google sin verificar");
  return { sub: user.sub, email: user.email };
}
