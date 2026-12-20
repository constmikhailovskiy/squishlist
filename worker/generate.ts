import type { Context, Hono } from "hono";
import type { AppEnv } from "./app";
import { requireDevice } from "./identity";
import { buildPrompt } from "./prompt";
import { toItem, type ItemRow } from "./rows";
import { ownItem } from "./items";

export const PER_LIST_PER_DAY = 10;
export const SITE_PER_DAY = 30;
export const MODEL = "@cf/black-forest-labs/flux-1-schnell";

/**
 * Бере місце в обох лічильниках (список і весь сайт) за UTC-добу. false — якщо будь-який повний.
 * Кожен крок — один умовний UPDATE, тож два одночасні запити не проскочать ліміт.
 */
export async function takeGenerationSlot(db: D1Database, listId: string, day: string): Promise<boolean> {
  const list = await db
    .prepare(
      `UPDATE lists SET gen_count = CASE WHEN gen_day = ? THEN gen_count + 1 ELSE 1 END, gen_day = ?
       WHERE id = ? AND (gen_day IS NOT ? OR gen_count < ?)`,
    )
    .bind(day, day, listId, day, PER_LIST_PER_DAY)
    .run();
  if (!list.meta.changes) return false;
  const site = await db
    .prepare(
      `INSERT INTO counters (day, gen_count) VALUES (?, 1)
       ON CONFLICT(day) DO UPDATE SET gen_count = gen_count + 1 WHERE gen_count < ?`,
    )
    .bind(day, SITE_PER_DAY)
    .run();
  if (site.meta.changes) return true;
  await giveBackList(db, listId, day);
  return false;
}

const giveBackList = (db: D1Database, listId: string, day: string) =>
  db.prepare("UPDATE lists SET gen_count = gen_count - 1 WHERE id = ? AND gen_day = ? AND gen_count > 0").bind(listId, day).run();

async function giveBack(db: D1Database, listId: string, day: string) {
  await giveBackList(db, listId, day);
  await db.prepare("UPDATE counters SET gen_count = gen_count - 1 WHERE day = ? AND gen_count > 0").bind(day).run();
}

export type GenResult = "ok" | "limit" | "failed";

/** Генерує картинку для позиції і робить її показаною. Невдала спроба ліміт не з'їдає. */
export async function generateFor(c: Context<AppEnv>, listId: string, itemId: string): Promise<GenResult> {
  const db = c.env.DB;
  const day = c.get("deps").now().toISOString().slice(0, 10);
  if (!(await takeGenerationSlot(db, listId, day))) return "limit";
  const row = await db.prepare("SELECT * FROM items WHERE id = ?").bind(itemId).first<ItemRow>();
  if (!row) return "failed";
  try {
    const prompt = buildPrompt({ hint: row.image_hint, title: row.title, tags: JSON.parse(row.tags) as string[] });
    const out = (await c.env.AI.run(MODEL, { prompt, steps: 4 })) as { image?: string };
    if (!out.image) throw new Error("no image");
    const bytes = Uint8Array.from(atob(out.image), (ch) => ch.charCodeAt(0));
    const n = row.gen_n + 1;
    const key = `gen/${itemId}/${n}.jpg`;
    await c.env.IMAGES.put(key, bytes, { httpMetadata: { contentType: "image/jpeg" } });
    await db
      .prepare("UPDATE items SET gen_n = ?, image_key = ?, image_kind = 'generated', image_w = 1024, image_h = 1024 WHERE id = ?")
      .bind(n, key, itemId)
      .run();
    return "ok";
  } catch {
    await giveBack(db, listId, day);
    return "failed";
  }
}

export function registerGenerateRoutes(app: Hono<AppEnv>) {
  app.post("/api/items/:id/generate", requireDevice, async (c) => {
    const row = await ownItem(c, c.req.param("id"));
    if (!row) return c.json({ error: "not found" }, 404);
    const r = await generateFor(c, row.list_id, row.id);
    if (r === "limit") return c.json({ error: "limit" }, 429);
    if (r === "failed") return c.json({ error: "generation failed" }, 502);
    const fresh = await c.env.DB.prepare("SELECT * FROM items WHERE id = ?").bind(row.id).first<ItemRow>();
    return c.json(toItem(fresh!));
  });
}
