import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { Env } from "../../worker/env";

/** D1 на вбудованому SQLite з Node, у пам'яті, з міграціями: лише та частина, якою користується Worker. */
export function fakeD1(): D1Database {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  for (const f of readdirSync("migrations").filter((n) => n.endsWith(".sql")).sort()) db.exec(readFileSync(`migrations/${f}`, "utf8"));
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    async first<T>() {
      return (db.prepare(sql).get(...(args as never[])) ?? null) as T | null;
    },
    async all<T>() {
      return { results: db.prepare(sql).all(...(args as never[])) as T[], success: true, meta: {} };
    },
    async run() {
      const r = db.prepare(sql).run(...(args as never[]));
      return { success: true, meta: { changes: Number(r.changes) } };
    },
  });
  return {
    prepare: (sql: string) => stmt(sql),
    async batch(list: { run(): Promise<unknown> }[]) {
      const out = [];
      for (const s of list) out.push(await s.run());
      return out;
    },
  } as unknown as D1Database;
}

export type StoredObject = { body: Uint8Array; type: string };

/** R2 на Map: put / get / delete. */
export function fakeR2(store: Map<string, StoredObject>): R2Bucket {
  return {
    async put(key: string, value: ArrayBuffer | Uint8Array, opts?: { httpMetadata?: { contentType?: string } }) {
      const body = value instanceof Uint8Array ? value : new Uint8Array(value);
      store.set(key, { body, type: opts?.httpMetadata?.contentType ?? "application/octet-stream" });
      return {};
    },
    async get(key: string) {
      const o = store.get(key);
      if (!o) return null;
      return { body: new Blob([o.body as Uint8Array<ArrayBuffer>]).stream(), httpMetadata: { contentType: o.type } };
    },
    async delete(keys: string | string[]) {
      for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k);
    },
  } as unknown as R2Bucket;
}

/** 1×1 JPEG-подібні байти: модель «малює» завжди однакове. */
export const FAKE_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);

export type FakeEnv = Env & { r2: Map<string, StoredObject>; aiCalls: string[]; aiFails: { on: boolean } };

export function fakeEnv(opts: { invite?: string } = {}): FakeEnv {
  const r2 = new Map<string, StoredObject>();
  const aiCalls: string[] = [];
  const aiFails = { on: false };
  const AI = {
    async run(_model: string, input: { prompt: string }) {
      if (aiFails.on) throw new Error("model down");
      aiCalls.push(input.prompt);
      return { image: Buffer.from(FAKE_JPEG).toString("base64") };
    },
  } as unknown as Ai;
  return { DB: fakeD1(), IMAGES: fakeR2(r2), AI, INVITE_CODE: opts.invite ?? "test-invite", r2, aiCalls, aiFails };
}

/** fetch за таблицею URL → відповідь; все інше — мережева помилка. */
export function fakeFetch(routes: Record<string, () => Response>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const r = routes[url];
    if (!r) throw new TypeError(`network: ${url}`);
    return r();
  }) as typeof fetch;
}
