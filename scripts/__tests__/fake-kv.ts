import type { Kv } from "../lib/almacen";

/** A KV namespace in memory whose clock only moves when the test says so. */
export class FakeKv implements Kv {
  store = new Map<string, { value: string; expira?: number }>();
  segundos = 0;
  private vivo(key: string) {
    const e = this.store.get(key);
    if (e?.expira !== undefined && e.expira <= this.segundos)
      this.store.delete(key);
    return this.store.get(key);
  }
  advance(segundos: number) {
    this.segundos += segundos;
  }
  async get(key: string) {
    return this.vivo(key)?.value ?? null;
  }
  async put(key: string, value: string, options?: { expirationTtl?: number }) {
    this.store.set(key, {
      value,
      ...(options?.expirationTtl
        ? { expira: this.segundos + options.expirationTtl }
        : {}),
    });
  }
  async delete(key: string) {
    this.store.delete(key);
  }
  async list(prefix: string) {
    return [...this.store.keys()]
      .filter((k) => k.startsWith(prefix) && this.vivo(k))
      .sort();
  }
  /** Everything stored, as one string, to look for things that must not be there. */
  dump() {
    return JSON.stringify([...this.store.entries()]);
  }
}
