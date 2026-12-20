import { describe, expect, it } from "vitest";
import { ANNA, BOHDAN, call, insertItem, makeList, OWNER, setup } from "./helpers";

async function world() {
  const ctx = setup();
  const shareId = await makeList(ctx);
  await insertItem(ctx, shareId, "lamp");
  await insertItem(ctx, shareId, "book");
  return { ctx, shareId };
}

const reserve = (ctx: ReturnType<typeof setup>, shareId: string, id: string, key: string, method = "POST") =>
  call(ctx, method, `/api/l/${shareId}/items/${id}/reserve`, key, method === "POST" ? {} : undefined);

describe("what the owner receives", () => {
  it("never contains a status or a reservation, on either route", async () => {
    const { ctx, shareId } = await world();
    expect((await reserve(ctx, shareId, "lamp", ANNA)).status).toBe(201);
    const share = await call(ctx, "GET", `/api/l/${shareId}`, OWNER);
    const shareText = await share.text();
    expect(JSON.parse(shareText).isOwner).toBe(true);
    const mine = await (await call(ctx, "GET", "/api/list", OWNER)).text();
    for (const text of [shareText, mine]) {
      expect(text).not.toContain('"status"');
      expect(text.toLowerCase()).not.toContain("reserv");
    }
  });

  it("gets the same 404 for reserve and undo on own items, reserved or not", async () => {
    const { ctx, shareId } = await world();
    await reserve(ctx, shareId, "lamp", ANNA);
    for (const id of ["lamp", "book"]) {
      for (const method of ["POST", "DELETE"]) {
        const res = await reserve(ctx, shareId, id, OWNER, method);
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: "not found" });
      }
    }
  });
});

describe("visitors reserving", () => {
  it("see statuses, with their own reservation as mine", async () => {
    const { ctx, shareId } = await world();
    await reserve(ctx, shareId, "lamp", ANNA);
    const res = await call(ctx, "GET", `/api/l/${shareId}`, BOHDAN);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { isOwner: boolean; items: { id: string; status: string }[] };
    expect(body.isOwner).toBe(false);
    expect(body.items.map((i) => [i.id, i.status])).toEqual([["lamp", "reserved"], ["book", "available"]]);
    const anna = (await (await call(ctx, "GET", `/api/l/${shareId}`, ANNA)).json()) as { items: { status: string }[] };
    expect(anna.items[0]?.status).toBe("mine");
    const anon = (await (await call(ctx, "GET", `/api/l/${shareId}`)).json()) as { items: { status: string }[] };
    expect(anon.items.map((i) => i.status)).toEqual(["reserved", "available"]);
  });

  it("can't take a reserved item or undo someone else's reservation", async () => {
    const { ctx, shareId } = await world();
    expect((await reserve(ctx, shareId, "lamp", ANNA)).status).toBe(201);
    expect((await reserve(ctx, shareId, "lamp", BOHDAN)).status).toBe(409);
    expect((await reserve(ctx, shareId, "lamp", BOHDAN, "DELETE")).status).toBe(403);
    expect((await reserve(ctx, shareId, "lamp", ANNA, "DELETE")).status).toBe(204);
    expect((await reserve(ctx, shareId, "lamp", BOHDAN)).status).toBe(201);
  });

  it("lets exactly one of two simultaneous reservations win", async () => {
    const { ctx, shareId } = await world();
    const res = await Promise.all([reserve(ctx, shareId, "book", ANNA), reserve(ctx, shareId, "book", BOHDAN)]);
    expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it("needs a device key to reserve", async () => {
    const { ctx, shareId } = await world();
    const res = await ctx.app.request(`/api/l/${shareId}/items/lamp/reserve`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }, ctx.env);
    expect(res.status).toBe(401);
  });

  it("gets 404 for an unknown list or another list's item", async () => {
    const { ctx, shareId } = await world();
    const other = await makeList(ctx, BOHDAN);
    await insertItem(ctx, other, "kettle");
    expect((await call(ctx, "GET", "/api/l/nope")).status).toBe(404);
    expect((await reserve(ctx, shareId, "kettle", ANNA)).status).toBe(404);
  });

  it("loses the reservation when the owner deletes the item", async () => {
    const { ctx, shareId } = await world();
    await reserve(ctx, shareId, "lamp", ANNA);
    await ctx.env.DB.prepare("DELETE FROM items WHERE id = 'lamp'").run();
    const n = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM reservations").first<{ n: number }>();
    expect(n?.n).toBe(0);
  });
});
