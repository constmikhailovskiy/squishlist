import type { Item, Picture } from "../shared/types";

export type ItemRow = {
  id: string; list_id: string; position: number; title: string; note: string; links: string; tags: string;
  want_most: number; image_hint: string; image_key: string | null; image_kind: string | null;
  image_w: number | null; image_h: number | null; preview_key: string | null; preview_w: number | null;
  preview_h: number | null; gen_n: number; price_uah: number | null;
};

export type ListRow = { id: string; share_id: string; owner_hash: string; title: string };

export function toItem(r: ItemRow): Item {
  const kind = r.image_kind === "preview" || r.image_kind === "generated" ? r.image_kind : null;
  const image: Picture | null =
    kind && r.image_key && r.image_w && r.image_h ? { url: `/img/${r.image_key}`, kind, w: r.image_w, h: r.image_h } : null;
  return {
    id: r.id,
    title: r.title,
    note: r.note,
    links: JSON.parse(r.links) as string[],
    tags: JSON.parse(r.tags) as string[],
    wantMost: r.want_most === 1,
    imageHint: r.image_hint,
    image,
    hasPreview: r.preview_key !== null,
    priceUah: r.price_uah ?? null,
    position: r.position,
  };
}

export async function itemsOf(db: D1Database, listId: string): Promise<Item[]> {
  const { results } = await db.prepare("SELECT * FROM items WHERE list_id = ? ORDER BY position").bind(listId).all<ItemRow>();
  return results.map(toItem);
}

export const listByOwner = (db: D1Database, ownerHash: string) =>
  db.prepare("SELECT * FROM lists WHERE owner_hash = ?").bind(ownerHash).first<ListRow>();
