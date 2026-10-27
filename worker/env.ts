import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";

export interface Env {
  OAUTH_KV: KVNamespace;
  OAUTH_PROVIDER: OAuthHelpers;
  /** Public https origin of this Worker, e.g. https://rbr-mcp.example.workers.dev */
  PUBLIC_URL: string;
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  /** Google sign-in is offered only when both are set. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Secret: {"usuarios": {"github:login": ["2026-11-28-SLP"]}}. See access.ts. */
  RBR_ACCESS: string;
  /** Secret: {"2026-11-28-SLP": {"codigo": "...", "emitido": "2026-10-26"}}. See scripts/lib/codigos.ts. */
  RBR_CODIGOS?: string;
  /** Contact address shown on the privacy page; optional. */
  CONTACTO?: string;
  /** Local testing only: base URLs of fake providers. Ignored unless PUBLIC_URL is localhost. */
  GITHUB_MOCK_URL?: string;
  GOOGLE_MOCK_URL?: string;
}
