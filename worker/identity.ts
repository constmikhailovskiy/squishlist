import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "./app";
import { LIMITS } from "../shared/schemas";

/** 32 випадкові байти в base64url без «=»: рівно 43 символи. */
export const DEVICE_KEY = /^[A-Za-z0-9_-]{43}$/;

export async function hashKey(key: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Порівняння без раннього виходу, щоб час відповіді не підказував код запрошення. */
export function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export function bearer(header: string | undefined): string | null {
  const m = /^Bearer (\S+)$/.exec(header ?? "");
  return m?.[1] && DEVICE_KEY.test(m[1]) ? m[1] : null;
}

/** Ключ пристрою обов'язковий: без нього 401. */
export const requireDevice: MiddlewareHandler<AppEnv> = async (c, next) => {
  const key = bearer(c.req.header("authorization"));
  if (!key) return c.json({ error: "no device" }, 401);
  c.set("deviceHash", await hashKey(key));
  await next();
};

/** Записи лише JSON-ом (чужий сайт не відправить форму від імені відвідувача) і невеликі. */
export const jsonOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.req.method === "GET" || c.req.method === "HEAD" || c.req.method === "DELETE") return next();
  if (!(c.req.header("content-type") ?? "").toLowerCase().startsWith("application/json")) return c.json({ error: "json only" }, 415);
  const len = Number(c.req.header("content-length") ?? "0");
  if (len > LIMITS.body) return c.json({ error: "too large" }, 413);
  await next();
};

/** Випадковий id у base64url заданої довжини в байтах. */
export function randomId(bytes = 16): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
