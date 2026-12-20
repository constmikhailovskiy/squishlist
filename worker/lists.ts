import type { Hono } from "hono";
import type { AppEnv } from "./app";
import { CreateList, PatchList } from "../shared/schemas";
import { randomId, requireDevice, sameSecret } from "./identity";
import { itemsOf, listByOwner } from "./rows";
import type { ListView } from "../shared/types";
import { readJson } from "./http";

export function registerListRoutes(app: Hono<AppEnv>) {
  app.post("/api/list", requireDevice, async (c) => {
    // Без секрету (або з надто коротким) не пускаємо нікого: інакше порожній код збігся б із порожнім секретом.
    if (typeof c.env.INVITE_CODE !== "string" || c.env.INVITE_CODE.length < 8) return c.json({ error: "not configured" }, 503);
    const body = await readJson(c, CreateList);
    if (!body || !sameSecret(body.invite, c.env.INVITE_CODE)) return c.json({ error: "invite" }, 403);
    const hash = c.get("deviceHash");
    const now = c.get("deps").now().toISOString();
    const res = await c.env.DB.prepare(
      "INSERT INTO lists (id, share_id, owner_hash, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(owner_hash) DO NOTHING",
    )
      .bind(randomId(), randomId(16), hash, now)
      .run();
    const list = await listByOwner(c.env.DB, hash);
    if (!list) return c.json({ error: "unavailable" }, 503);
    return c.json({ shareId: list.share_id, title: list.title }, res.meta.changes ? 201 : 200);
  });

  app.get("/api/list", requireDevice, async (c) => {
    const list = await listByOwner(c.env.DB, c.get("deviceHash"));
    if (!list) return c.json({ error: "not found" }, 404);
    c.header("cache-control", "no-store");
    const view: ListView = { shareId: list.share_id, title: list.title, items: await itemsOf(c.env.DB, list.id) };
    return c.json(view);
  });

  app.patch("/api/list", requireDevice, async (c) => {
    const body = await readJson(c, PatchList);
    if (!body) return c.json({ error: "invalid" }, 400);
    const r = await c.env.DB.prepare("UPDATE lists SET title = ? WHERE owner_hash = ?").bind(body.title, c.get("deviceHash")).run();
    if (!r.meta.changes) return c.json({ error: "not found" }, 404);
    return c.json({ title: body.title });
  });
}
