import type { Context, Hono } from "hono";
import type { AppEnv } from "./app";
import { bearer, hashKey, requireDevice } from "./identity";
import { itemsOf, type ListRow } from "./rows";
import { viewItems, type ReservationRef } from "./visibility";
import type { ShareView } from "../shared/types";

const SHARE_ID = /^[A-Za-z0-9_-]{22}$/;
const ITEM_ID = /^[A-Za-z0-9_-]{1,64}$/;
const notFound = (c: Context) => c.json({ error: "not found" }, 404);

const listByShare = (db: D1Database, shareId: string) =>
  SHARE_ID.test(shareId) ? db.prepare("SELECT * FROM lists WHERE share_id = ?").bind(shareId).first<ListRow>() : Promise.resolve(null);

/**
 * Позиція чужого списку для бронювання, або null.
 * Власник отримує null ЗАВЖДИ — ще до того, як хтось читав таблицю reservations,
 * тож відповідь (404) однакова для заброньованої і вільної позиції.
 */
async function reservable(c: Context<AppEnv>): Promise<{ itemId: string } | null> {
  const list = await listByShare(c.env.DB, c.req.param("shareId") ?? "");
  if (!list || list.owner_hash === c.get("deviceHash")) return null;
  const itemId = c.req.param("itemId") ?? "";
  if (!ITEM_ID.test(itemId)) return null;
  const item = await c.env.DB.prepare("SELECT id FROM items WHERE id = ? AND list_id = ?").bind(itemId, list.id).first<{ id: string }>();
  return item ? { itemId } : null;
}

export function registerShareRoutes(app: Hono<AppEnv>) {
  app.get("/api/l/:shareId", async (c) => {
    const list = await listByShare(c.env.DB, c.req.param("shareId"));
    if (!list) return notFound(c);
    const key = bearer(c.req.header("authorization"));
    const viewer = key ? await hashKey(key) : null;
    const isOwner = viewer === list.owner_hash;
    const items = await itemsOf(c.env.DB, list.id);
    // Власнику таблицю бронювань навіть не читаємо.
    const reservations = isOwner
      ? []
      : (
          await c.env.DB.prepare(
            "SELECT r.item_id AS itemId, r.by_hash AS byHash FROM reservations r JOIN items i ON i.id = r.item_id WHERE i.list_id = ?",
          )
            .bind(list.id)
            .all<ReservationRef>()
        ).results;
    c.header("cache-control", "no-store");
    const view: ShareView = { title: list.title, isOwner, items: viewItems(items, reservations, viewer, list.owner_hash) };
    return c.json(view);
  });

  app.post("/api/l/:shareId/items/:itemId/reserve", requireDevice, async (c) => {
    const t = await reservable(c);
    if (!t) return notFound(c);
    const r = await c.env.DB.prepare("INSERT INTO reservations (item_id, by_hash, created_at) VALUES (?, ?, ?) ON CONFLICT(item_id) DO NOTHING")
      .bind(t.itemId, c.get("deviceHash"), c.get("deps").now().toISOString())
      .run();
    if (!r.meta.changes) return c.json({ error: "taken" }, 409);
    return c.json({ status: "mine" }, 201);
  });

  app.delete("/api/l/:shareId/items/:itemId/reserve", requireDevice, async (c) => {
    const t = await reservable(c);
    if (!t) return notFound(c);
    const row = await c.env.DB.prepare("SELECT by_hash FROM reservations WHERE item_id = ?").bind(t.itemId).first<{ by_hash: string }>();
    if (!row) return notFound(c);
    if (row.by_hash !== c.get("deviceHash")) return c.json({ error: "forbidden" }, 403);
    await c.env.DB.prepare("DELETE FROM reservations WHERE item_id = ? AND by_hash = ?").bind(t.itemId, c.get("deviceHash")).run();
    return c.body(null, 204);
  });
}
