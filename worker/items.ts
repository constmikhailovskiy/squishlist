import type { Context, Hono } from "hono";
import type { AppEnv } from "./app";
import { CreateItem, PatchItem } from "../shared/schemas";
import { randomId, requireDevice } from "./identity";
import { listByOwner, toItem, type ItemRow } from "./rows";
import { clampRatio, storeRemoteImage } from "./images";
import { normalizeTags } from "./tags";
import { readJson } from "./http";
import { generateFor } from "./generate";

const notFound = (c: Context) => c.json({ error: "not found" }, 404);

/** Позиція, що належить списку цього пристрою, або null. */
export async function ownItem(c: Context<AppEnv>, itemId: string): Promise<ItemRow | null> {
  return c.env.DB.prepare("SELECT i.* FROM items i JOIN lists l ON l.id = i.list_id WHERE i.id = ? AND l.owner_hash = ?")
    .bind(itemId, c.get("deviceHash"))
    .first<ItemRow>();
}

const getRow = (db: D1Database, id: string) => db.prepare("SELECT * FROM items WHERE id = ?").bind(id).first<ItemRow>();

/** Ключі R2, які належать позиції. */
function keysOf(r: ItemRow): string[] {
  const keys = new Set<string>();
  if (r.image_key) keys.add(r.image_key);
  if (r.preview_key) keys.add(r.preview_key);
  for (let n = 1; n <= r.gen_n; n++) keys.add(`gen/${r.id}/${n}.jpg`);
  return [...keys];
}

export function registerItemRoutes(app: Hono<AppEnv>) {
  app.post("/api/items", requireDevice, async (c) => {
    const body = await readJson(c, CreateItem);
    if (!body) return c.json({ error: "invalid" }, 400);
    const tags = normalizeTags(body.tags);
    if (!tags) return c.json({ error: "invalid" }, 400);
    const list = await listByOwner(c.env.DB, c.get("deviceHash"));
    if (!list) return notFound(c);
    const id = randomId(16);
    let preview: { key: string; w: number; h: number } | null = null;
    if (body.imageUrl) {
      const key = await storeRemoteImage(c.env.IMAGES, c.get("deps").fetch, body.imageUrl, `prev/${id}`);
      if (key) preview = { key, ...clampRatio(body.imageW ?? 1000, body.imageH ?? 1000) };
    }
    await c.env.DB.prepare(
      `INSERT INTO items (id, list_id, position, title, note, links, tags, want_most, image_hint,
         image_key, image_kind, image_w, image_h, preview_key, preview_w, preview_h, price_uah, created_at)
       VALUES (?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM items WHERE list_id = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id, list.id, list.id, body.title, body.note, JSON.stringify(body.links), JSON.stringify(tags), body.wantMost ? 1 : 0, body.imageHint,
        preview?.key ?? null, preview ? "preview" : null, preview?.w ?? null, preview?.h ?? null,
        preview?.key ?? null, preview?.w ?? null, preview?.h ?? null, body.priceUah ?? null, c.get("deps").now().toISOString(),
      )
      .run();
    // Без картинки — одразу генеруємо (якщо ліміт дозволяє; ні — позиція лишається без картинки).
    if (!preview) await generateFor(c, list.id, id).catch(() => null);
    return c.json(toItem((await getRow(c.env.DB, id))!), 201);
  });

  app.patch("/api/items/:id", requireDevice, async (c) => {
    const row = await ownItem(c, c.req.param("id"));
    if (!row) return notFound(c);
    const body = await readJson(c, PatchItem);
    if (!body) return c.json({ error: "invalid" }, 400);
    const sets: string[] = [];
    const args: unknown[] = [];
    const set = (col: string, v: unknown) => {
      sets.push(`${col} = ?`);
      args.push(v);
    };
    if (body.title !== undefined) set("title", body.title);
    if (body.note !== undefined) set("note", body.note);
    if (body.links !== undefined) set("links", JSON.stringify(body.links));
    if (body.tags !== undefined) {
      const tags = normalizeTags(body.tags);
      if (!tags) return c.json({ error: "invalid" }, 400);
      set("tags", JSON.stringify(tags));
    }
    if (body.wantMost !== undefined) set("want_most", body.wantMost ? 1 : 0);
    if (body.imageHint !== undefined) set("image_hint", body.imageHint);
    if (body.position !== undefined) set("position", body.position);
    if (body.priceUah !== undefined) set("price_uah", body.priceUah);
    if (body.useImage === "preview") {
      if (!row.preview_key) return c.json({ error: "no preview" }, 409);
      set("image_key", row.preview_key);
      set("image_kind", "preview");
      set("image_w", row.preview_w);
      set("image_h", row.preview_h);
    }
    if (body.useImage === "generated") {
      if (!row.gen_n) return c.json({ error: "no generated" }, 409);
      set("image_key", `gen/${row.id}/${row.gen_n}.jpg`);
      set("image_kind", "generated");
      set("image_w", 1024);
      set("image_h", 1024);
    }
    if (sets.length) await c.env.DB.prepare(`UPDATE items SET ${sets.join(", ")} WHERE id = ?`).bind(...args, row.id).run();
    return c.json(toItem((await getRow(c.env.DB, row.id))!));
  });

  app.delete("/api/items/:id", requireDevice, async (c) => {
    const row = await ownItem(c, c.req.param("id"));
    if (!row) return notFound(c);
    await c.env.DB.prepare("DELETE FROM items WHERE id = ?").bind(row.id).run();
    const keys = keysOf(row);
    if (keys.length) await c.env.IMAGES.delete(keys);
    return c.body(null, 204);
  });

  app.get("/img/:key{.+}", async (c) => {
    const key = c.req.param("key");
    if (!/^(prev\/[A-Za-z0-9_-]+\.(jpg|png|webp|gif)|gen\/[A-Za-z0-9_-]+\/\d+\.jpg)$/.test(key)) return notFound(c);
    const obj = await c.env.IMAGES.get(key);
    if (!obj) return notFound(c);
    return new Response(obj.body, {
      headers: {
        "content-type": obj.httpMetadata?.contentType ?? "application/octet-stream",
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  });
}
