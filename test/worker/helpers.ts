import { createApp } from "../../worker/app";
import { fakeEnv, type FakeEnv } from "./fakes";
import type { Deps } from "../../worker/env";

export const OWNER = "O".repeat(43);
export const ANNA = "A".repeat(43);
export const BOHDAN = "B".repeat(43);

export type Ctx = { app: ReturnType<typeof createApp>; env: FakeEnv; advance(ms: number): void };

export function setup(over: Partial<Deps> = {}, start = new Date("2026-12-20T10:00:00Z")): Ctx {
  let now = start;
  const env = fakeEnv();
  const app = createApp({ now: () => now, fetch: over.fetch ?? (async () => { throw new TypeError("offline"); }) });
  return { app, env, advance: (ms) => { now = new Date(now.getTime() + ms); } };
}

export const auth = (key: string) => ({ authorization: `Bearer ${key}` });

export function call(ctx: Ctx, method: string, path: string, key?: string, body?: unknown) {
  const headers: Record<string, string> = key ? auth(key) : {};
  if (body !== undefined) headers["content-type"] = "application/json";
  return ctx.app.request(path, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }, ctx.env);
}

/** Створює список власника і повертає shareId. */
export async function makeList(ctx: Ctx, key = OWNER): Promise<string> {
  const res = await call(ctx, "POST", "/api/list", key, { invite: "test-invite" });
  return ((await res.json()) as { shareId: string }).shareId;
}

/** Позиція напряму в базі: для тестів, яким маршрут створення не потрібен. */
export async function insertItem(ctx: Ctx, shareId: string, id: string, tags: string[] = []): Promise<void> {
  const list = await ctx.env.DB.prepare("SELECT id FROM lists WHERE share_id = ?").bind(shareId).first<{ id: string }>();
  await ctx.env.DB.prepare(
    "INSERT INTO items (id, list_id, position, title, links, tags, created_at) VALUES (?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM items), ?, ?, ?, ?)",
  )
    .bind(id, list!.id, `Річ ${id}`, JSON.stringify(["https://shop.example/" + id]), JSON.stringify(tags), "2026-12-20T10:00:00Z")
    .run();
}
