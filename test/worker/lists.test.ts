import { describe, expect, it } from "vitest";
import { ANNA, call, OWNER, setup } from "./helpers";

describe("starting a list", () => {
  it("needs the invite code", async () => {
    const ctx = setup();
    expect((await call(ctx, "POST", "/api/list", OWNER, {})).status).toBe(403);
    expect((await call(ctx, "POST", "/api/list", OWNER, { invite: "wrong" })).status).toBe(403);
    const ok = await call(ctx, "POST", "/api/list", OWNER, { invite: "test-invite" });
    expect(ok.status).toBe(201);
    const body = (await ok.json()) as { shareId: string; title: string };
    expect(body.shareId).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(body.title).toBe("");
  });

  it("gives one device exactly one list", async () => {
    const ctx = setup();
    const a = (await (await call(ctx, "POST", "/api/list", OWNER, { invite: "test-invite" })).json()) as { shareId: string };
    const again = await call(ctx, "POST", "/api/list", OWNER, { invite: "test-invite" });
    expect(again.status).toBe(200);
    expect(((await again.json()) as { shareId: string }).shareId).toBe(a.shareId);
    const n = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM lists").first<{ n: number }>();
    expect(n?.n).toBe(1);
  });

  it("needs a well-formed device key and JSON", async () => {
    const ctx = setup();
    expect((await call(ctx, "POST", "/api/list", undefined, { invite: "test-invite" })).status).toBe(401);
    expect((await call(ctx, "POST", "/api/list", "short", { invite: "test-invite" })).status).toBe(401);
    const res = await ctx.app.request(
      "/api/list",
      { method: "POST", headers: { authorization: `Bearer ${OWNER}`, "content-type": "text/plain" }, body: "{}" },
      ctx.env,
    );
    expect(res.status).toBe(415);
  });
});

describe("invite secret missing", () => {
  it("refuses every list, even with an empty code", async () => {
    const ctx = setup();
    (ctx.env as { INVITE_CODE?: string }).INVITE_CODE = undefined;
    expect((await call(ctx, "POST", "/api/list", OWNER, { invite: "" })).status).toBe(503);
    expect((await call(ctx, "POST", "/api/list", OWNER, { invite: "anything" })).status).toBe(503);
  });

  it("refuses an empty code even when the secret is set", async () => {
    const ctx = setup();
    expect((await call(ctx, "POST", "/api/list", OWNER, { invite: "" })).status).toBe(403);
  });
});

describe("write rate limit", () => {
  it("answers 429 to writes when the limiter says no, and leaves reads alone", async () => {
    const ctx = setup();
    const seen: string[] = [];
    ctx.env.RATE_LIMITER = { limit: async ({ key }: { key: string }) => { seen.push(key); return { success: false }; } } as unknown as RateLimit;
    const res = await ctx.app.request("/api/list", { method: "POST", headers: { authorization: `Bearer ${OWNER}`, "content-type": "application/json", "cf-connecting-ip": "203.0.113.9" }, body: JSON.stringify({ invite: "test-invite" }) }, ctx.env);
    expect(res.status).toBe(429);
    expect(seen).toEqual(["203.0.113.9"]);
    expect((await call(ctx, "GET", "/api/health")).status).toBe(200);
  });
});

describe("my list", () => {
  it("is 404 before a list exists, then returns it with a title I can set", async () => {
    const ctx = setup();
    expect((await call(ctx, "GET", "/api/list", ANNA)).status).toBe(404);
    await call(ctx, "POST", "/api/list", ANNA, { invite: "test-invite" });
    expect((await call(ctx, "PATCH", "/api/list", ANNA, { title: "Подарунки Анни" })).status).toBe(200);
    const res = await call(ctx, "GET", "/api/list", ANNA);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { title: string; items: unknown[] };
    expect(body.title).toBe("Подарунки Анни");
    expect(body.items).toEqual([]);
  });

  it("refuses a title over 80 characters", async () => {
    const ctx = setup();
    await call(ctx, "POST", "/api/list", ANNA, { invite: "test-invite" });
    expect((await call(ctx, "PATCH", "/api/list", ANNA, { title: "x".repeat(81) })).status).toBe(400);
  });
});
