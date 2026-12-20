import { describe, expect, it } from "vitest";
import { ANNA, call, makeList, OWNER, setup } from "./helpers";
import { fakeFetch, FAKE_JPEG } from "./fakes";
import type { Item } from "../../shared/types";

const IMG = "https://shop.example/lamp.jpg";
const jpeg = () => new Response(FAKE_JPEG, { headers: { "content-type": "image/jpeg" } });
const base = { title: "Лампа", links: ["https://shop.example/lamp"] };

async function owner(routes: Record<string, () => Response> = {}) {
  const ctx = setup({ fetch: fakeFetch(routes) });
  const shareId = await makeList(ctx);
  ctx.env.aiFails.on = true; // генерацію вмикає задача 6; тут картинка без неї
  return { ctx, shareId };
}
const create = async (ctx: ReturnType<typeof setup>, body: object, key = OWNER) => call(ctx, "POST", "/api/items", key, body);

describe("adding items", () => {
  it("copies the preview picture to R2 and serves it from /img", async () => {
    const { ctx } = await owner({ [IMG]: jpeg });
    const res = await create(ctx, { ...base, imageUrl: IMG, imageW: 800, imageH: 1000 });
    expect(res.status).toBe(201);
    const item = (await res.json()) as Item;
    expect(item.image).toEqual({ url: `/img/prev/${item.id}.jpg`, kind: "preview", w: 800, h: 1000 });
    expect(item.hasPreview).toBe(true);
    expect(ctx.env.r2.has(`prev/${item.id}.jpg`)).toBe(true);
    const img = await ctx.app.request(item.image!.url, {}, ctx.env);
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/jpeg");
    expect(img.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(FAKE_JPEG);
  });

  it("still saves the item, without a picture, when the picture is unusable", async () => {
    const big = new Uint8Array(6 * 1024 * 1024);
    const { ctx } = await owner({
      "https://shop.example/page": () => new Response("<html>", { headers: { "content-type": "text/html" } }),
      "https://shop.example/huge.jpg": () => new Response(big, { headers: { "content-type": "image/jpeg" } }),
    });
    for (const imageUrl of ["http://shop.example/lamp.jpg", "https://shop.example/page", "https://shop.example/huge.jpg", "https://gone.example/x.jpg"]) {
      const res = await create(ctx, { ...base, imageUrl, imageW: 10, imageH: 10 });
      expect(res.status).toBe(201);
      expect(((await res.json()) as Item).image).toBeNull();
    }
    expect(ctx.env.r2.size).toBe(0);
  });

  it("stores tags trimmed, lowercased and once", async () => {
    const { ctx } = await owner();
    const item = (await (await create(ctx, { ...base, tags: [" Desk", "desk ", "Books", ""] })).json()) as Item;
    expect(item.tags).toEqual(["desk", "books"]);
    expect((await create(ctx, { ...base, tags: ["a", "b", "c", "d", "e", "f", "g"] })).status).toBe(400);
  });

  it("accepts an item with no link at all", async () => {
    const { ctx } = await owner();
    const a = await create(ctx, { title: "Щось своє", links: [] });
    expect(a.status).toBe(201);
    expect(((await a.json()) as Item).links).toEqual([]);
    const b = await create(ctx, { title: "Без поля links" });
    expect(b.status).toBe(201);
    expect(((await b.json()) as Item).links).toEqual([]);
  });

  it("refuses non-https links, long titles and more than three links", async () => {
    const { ctx } = await owner();
    expect((await create(ctx, { ...base, links: ["http://shop.example"] })).status).toBe(400);
    expect((await create(ctx, { ...base, links: ["https://a.example", "https://b.example", "https://c.example", "https://d.example"] })).status).toBe(400);
    expect((await create(ctx, { ...base, title: "x".repeat(121) })).status).toBe(400);
    expect((await create(ctx, { ...base, note: "x".repeat(281) })).status).toBe(400);
  });

  it("clamps a very tall picture to 1:2", async () => {
    const { ctx } = await owner({ [IMG]: jpeg });
    const item = (await (await create(ctx, { ...base, imageUrl: IMG, imageW: 100, imageH: 1000 })).json()) as Item;
    expect(item.image?.w).toBe(100);
    expect(item.image?.h).toBe(200);
  });

  it("puts new items at the end and needs a list", async () => {
    const { ctx } = await owner();
    const a = (await (await create(ctx, base)).json()) as Item;
    const b = (await (await create(ctx, base)).json()) as Item;
    expect(b.position).toBeGreaterThan(a.position);
    expect((await create(ctx, base, ANNA)).status).toBe(404);
  });
});

describe("price in hryvnias", () => {
  it("is stored on create, changed and cleared on edit, and absent by default", async () => {
    const { ctx } = await owner();
    const plain = (await (await create(ctx, base)).json()) as Item;
    expect(plain.priceUah).toBeNull();
    const priced = (await (await create(ctx, { ...base, priceUah: 1299 })).json()) as Item;
    expect(priced.priceUah).toBe(1299);
    const changed = (await (await call(ctx, "PATCH", `/api/items/${priced.id}`, OWNER, { priceUah: 1499 })).json()) as Item;
    expect(changed.priceUah).toBe(1499);
    const cleared = (await (await call(ctx, "PATCH", `/api/items/${priced.id}`, OWNER, { priceUah: null })).json()) as Item;
    expect(cleared.priceUah).toBeNull();
  });

  it("refuses prices that aren't whole hryvnias between 1 and 10 000 000", async () => {
    const { ctx } = await owner();
    for (const priceUah of [0, -1, 12.5, 10_000_001]) expect((await create(ctx, { ...base, priceUah })).status).toBe(400);
  });
});

describe("editing and deleting", () => {
  it("lets only the owner edit or delete", async () => {
    const { ctx } = await owner();
    const item = (await (await create(ctx, base)).json()) as Item;
    await makeList(ctx, ANNA);
    expect((await call(ctx, "PATCH", `/api/items/${item.id}`, ANNA, { title: "моя" })).status).toBe(404);
    expect((await call(ctx, "DELETE", `/api/items/${item.id}`, ANNA)).status).toBe(404);
    const res = await call(ctx, "PATCH", `/api/items/${item.id}`, OWNER, { title: "Нова лампа", wantMost: true, position: 0.5, tags: ["Світло"] });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ title: "Нова лампа", wantMost: true, position: 0.5, tags: ["світло"] });
  });

  it("deletes the item with its reservation and its pictures", async () => {
    const { ctx, shareId } = await owner({ [IMG]: jpeg });
    const item = (await (await create(ctx, { ...base, imageUrl: IMG, imageW: 1, imageH: 1 })).json()) as Item;
    expect((await call(ctx, "POST", `/api/l/${shareId}/items/${item.id}/reserve`, ANNA, {})).status).toBe(201);
    expect((await call(ctx, "DELETE", `/api/items/${item.id}`, OWNER)).status).toBe(204);
    expect(ctx.env.r2.size).toBe(0);
    const n = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM reservations").first<{ n: number }>();
    expect(n?.n).toBe(0);
  });

  it("answers 404 for a missing picture", async () => {
    const { ctx } = await owner();
    expect((await ctx.app.request("/img/prev/nothing.jpg", {}, ctx.env)).status).toBe(404);
  });
});
