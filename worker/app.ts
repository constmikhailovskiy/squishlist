import { Hono } from "hono";
import type { Deps, Env } from "./env";
import { jsonOnly } from "./identity";
import { registerListRoutes } from "./lists";
import { registerShareRoutes } from "./shareRoutes";
import { registerItemRoutes } from "./items";
import { registerPreviewRoutes } from "./preview";
import { registerGenerateRoutes } from "./generate";

export type AppEnv = { Bindings: Env; Variables: { deviceHash: string; deps: Deps } };

export function createApp(over: Partial<Deps> = {}) {
  const deps: Deps = { now: () => new Date(), fetch: (...a) => fetch(...a), ...over };
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    c.set("deps", deps);
    await next();
  });
  app.use("/api/*", async (c, next) => {
    if (c.req.method === "GET" || c.req.method === "HEAD" || !c.env.RATE_LIMITER) return next();
    const { success } = await c.env.RATE_LIMITER.limit({ key: c.req.header("cf-connecting-ip") ?? "unknown" });
    if (!success) return c.json({ error: "busy" }, 429);
    await next();
  });
  app.use("/api/*", jsonOnly);
  app.get("/api/health", (c) => c.json({ ok: true }));
  registerListRoutes(app);
  registerShareRoutes(app);
  registerPreviewRoutes(app);
  registerItemRoutes(app);
  registerGenerateRoutes(app);
  return app;
}
