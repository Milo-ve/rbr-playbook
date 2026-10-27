/**
 * Who a person is for the connector: the provider they signed in with plus that provider's
 * name for them. The prefix keeps accounts apart: the GitHub login `ana@x.com` cannot exist,
 * and `github:milo` is never the same person as `google:milo@x.com`.
 */
export type Proveedor = "github" | "google";
export type Identidad = `github:${string}` | `google:${string}`;

export const PROVEEDORES: readonly Proveedor[] = ["github", "google"];

const GITHUB_LOGIN = /^[a-z\d](?:[a-z\d-]{0,38})$/;
const EMAIL = /^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/;

export function identidadGithub(login: string): Identidad {
  const l = login.trim().toLowerCase();
  if (!GITHUB_LOGIN.test(l)) throw new Error("Usuario de GitHub inválido");
  return `github:${l}`;
}

export function identidadGoogle(email: string): Identidad {
  const e = email.trim().toLowerCase();
  if (!EMAIL.test(e)) throw new Error("Correo inválido");
  return `google:${e}`;
}

/** A key as an admin writes it. Without a prefix it means a GitHub login (the original format). */
export function parseIdentidad(raw: string): Identidad {
  const i = raw.indexOf(":");
  if (i < 0) return identidadGithub(raw);
  const prefijo = raw.slice(0, i).toLowerCase();
  const resto = raw.slice(i + 1);
  if (prefijo === "github") return identidadGithub(resto);
  if (prefijo === "google") return identidadGoogle(resto);
  throw new Error("Proveedor desconocido (usa github: o google:)");
}

export function proveedorDe(identidad: Identidad): Proveedor {
  return identidad.startsWith("google:") ? "google" : "github";
}

/** A name that is safe to put in a reply or a log: never the e-mail of a Google account. */
export function etiqueta(identidad: Identidad): string {
  return identidad.startsWith("github:")
    ? identidad.slice("github:".length)
    : "cuenta de Google";
}
