import { describe, expect, it } from "vitest";
import { createApp } from "../../worker/app";
import { fakeEnv } from "./fakes";

describe("health", () => {
  it("answers /api/health and applies the schema", async () => {
    const env = fakeEnv();
    const res = await createApp().request("/api/health", {}, env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const t = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all<{ name: string }>();
    expect(t.results.map((r) => r.name)).toEqual(["counters", "items", "lists", "reservations"]);
  });
});
