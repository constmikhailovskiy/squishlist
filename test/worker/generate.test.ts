import { describe, expect, it } from "vitest";
import { ANNA, BOHDAN, call, makeList, OWNER, setup } from "./helpers";
import { fakeFetch, FAKE_JPEG } from "./fakes";
import type { Item } from "../../shared/types";

const IMG = "https://shop.example/lamp.jpg";
const jpeg = () => new Response(FAKE_JPEG, { headers: { "content-type": "image/jpeg" } });
const base = { title: "Лампа", links: ["https://shop.example/lamp"], imageHint: "a brass lamp" };
const DAY = 24 * 60 * 60 * 1000;

async function ownerWithItem(ctx = setup({ fetch: fakeFetch({ [IMG]: jpeg }) }), key = OWNER) {
  await makeList(ctx, key);
  const item = (await (await call(ctx, "POST", "/api/items", key, { ...base, imageUrl: IMG, imageW: 3, imageH: 4 })).json()) as Item;
  return { ctx, item };
}
const gen = (ctx: ReturnType<typeof setup>, id: string, key = OWNER) => call(ctx, "POST", `/api/items/${id}/generate`, key, {});

describe("generating a picture", () => {
  it("draws one on request, and can switch back to the shop picture", async () => {
    const { ctx, item } = await ownerWithItem();
    const res = await gen(ctx, item.id);
    expect(res.status).toBe(200);
    const g = (await res.json()) as Item;
    expect(g.image).toEqual({ url: `/img/gen/${item.id}/1.jpg`, kind: "generated", w: 1024, h: 1024 });
    expect(ctx.env.aiCalls[0]).toContain("a brass lamp");
    expect(ctx.env.r2.get(`gen/${item.id}/1.jpg`)?.body).toEqual(FAKE_JPEG);
    const back = (await (await call(ctx, "PATCH", `/api/items/${item.id}`, OWNER, { useImage: "preview" })).json()) as Item;
    expect(back.image?.kind).toBe("preview");
    const again = (await (await call(ctx, "PATCH", `/api/items/${item.id}`, OWNER, { useImage: "generated" })).json()) as Item;
    expect(again.image?.url).toBe(`/img/gen/${item.id}/1.jpg`);
  });

  it("draws one automatically when an item is saved without a picture", async () => {
    const ctx = setup();
    await makeList(ctx);
    const item = (await (await call(ctx, "POST", "/api/items", OWNER, base)).json()) as Item;
    expect(ctx.env.aiCalls).toHaveLength(1);
    expect(item.image?.kind).toBe("generated");
    expect(item.hasPreview).toBe(false);
  });

  it("stops at 10 a day per list and starts again the next UTC day", async () => {
    const { ctx, item } = await ownerWithItem();
    for (let i = 0; i < 10; i++) expect((await gen(ctx, item.id)).status).toBe(200);
    const over = await gen(ctx, item.id);
    expect(over.status).toBe(429);
    expect(await over.json()).toEqual({ error: "limit" });
    expect(ctx.env.aiCalls).toHaveLength(10);
    ctx.advance(DAY);
    expect((await gen(ctx, item.id)).status).toBe(200);
  });

  it("stops at 30 a day across all lists", async () => {
    const ctx = setup({ fetch: fakeFetch({ [IMG]: jpeg }) });
    const keys = ["C", "D", "E", "F"].map((ch) => ch.repeat(43));
    const items: [string, string][] = [];
    for (const k of keys) items.push([k, (await ownerWithItem(ctx, k)).item.id]);
    let ok = 0;
    for (const [k, id] of items) for (let i = 0; i < 10; i++) if ((await gen(ctx, id, k)).status === 200) ok++;
    expect(ok).toBe(30);
    expect(ctx.env.aiCalls).toHaveLength(30);
  });

  it("is not reachable for visitors", async () => {
    const { ctx, item } = await ownerWithItem();
    await makeList(ctx, ANNA);
    expect((await gen(ctx, item.id, ANNA)).status).toBe(404);
    expect((await gen(ctx, item.id, BOHDAN)).status).toBe(404);
    expect(ctx.env.aiCalls).toHaveLength(0);
  });

  it("leaves the item as it was when the model fails", async () => {
    const { ctx, item } = await ownerWithItem();
    ctx.env.aiFails.on = true;
    expect((await gen(ctx, item.id)).status).toBe(502);
    const mine = (await (await call(ctx, "GET", "/api/list", OWNER)).json()) as { items: Item[] };
    expect(mine.items[0]?.image?.kind).toBe("preview");
  });
});
