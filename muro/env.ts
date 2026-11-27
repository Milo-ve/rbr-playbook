export interface Env {
  /** Aportes (`aportes/<id>.json`) and videos (`videos/<id>`). R2 is strongly consistent, so a decision in /admin shows on the wall at once. */
  MURO_R2: R2Bucket;
  /** Only rate-limit counters, which expire on their own. */
  MURO_KV: KVNamespace;
  /** Secret: password for /admin. Without it, /admin stays closed. */
  MURO_ADMIN?: string;
  /**
   * Optional: Cloudflare Browser Rendering, for a screenshot when a shared page offers no image of
   * its own. Without it, those links show their title and address only.
   */
  BROWSER?: Fetcher;
  /** Optional overrides of CUPO, in bytes, for tests or a smaller budget. */
  CUPO_AVISO_BYTES?: string;
  CUPO_TOPE_BYTES?: string;
}
