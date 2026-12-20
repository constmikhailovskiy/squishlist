import type { Hono } from "hono";
import type { AppEnv } from "./app";
import { PreviewReq } from "../shared/schemas";
import { requireDevice } from "./identity";
import { readJson } from "./http";
import { attrs, decode } from "./html";
import { parsePrice } from "./price";

const httpsOnly = (src: string | undefined, base: string): string | undefined => {
  if (!src) return undefined;
  try {
    const u = new URL(src, base);
    return u.protocol === "https:" ? u.href : undefined;
  } catch {
    return undefined;
  }
};

/** Назва і картинка з Open Graph / Twitter-тегів сторінки. Чиста функція: працює і в Node. */
export function parseMeta(html: string, pageUrl: string): { title?: string; image?: string } {
  const meta: Record<string, string> = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const k = (a.property ?? a.name ?? "").toLowerCase();
    if (k && a.content !== undefined && !(k in meta)) meta[k] = a.content.trim();
  }
  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const title = meta["og:title"] || meta["twitter:title"] || (titleTag ? decode(titleTag).replace(/\s+/g, " ").trim() : "");
  const image = [meta["og:image:secure_url"], meta["og:image"], meta["twitter:image"], meta["twitter:image:src"]]
    .map((s) => httpsOnly(s, pageUrl))
    .find(Boolean);
  return { ...(title ? { title } : {}), ...(image ? { image } : {}) };
}

/** https на публічний хост: не localhost, не приватні діапазони, не IPv6-літерали, не .local. */
export function isPublicHttpsUrl(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.startsWith("[")) return false;
  const ip = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (ip) {
    const [a, b] = [Number(ip[1]), Number(ip[2])];
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127))
      return false;
  }
  return true;
}

/** fetch, що сам іде за переадресаціями (≤ 3) і перевіряє кожну адресу. null — якщо щось не так. */
export async function safeFetch(fetcher: typeof fetch, url: string, init: RequestInit = {}): Promise<Response | null> {
  let at = url;
  for (let hop = 0; hop <= 3; hop++) {
    if (!isPublicHttpsUrl(at)) return null;
    let res: Response;
    try {
      res = await fetcher(at, { ...init, redirect: "manual", signal: AbortSignal.timeout(5000) });
    } catch {
      return null;
    }
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      if (!next) return null;
      at = new URL(next, at).href;
      continue;
    }
    return res.ok ? res : null;
  }
  return null;
}

/** Перші max байтів тексту відповіді. */
async function headText(res: Response, max: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let out = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    out += dec.decode(value, { stream: true });
    if (size >= max) {
      await reader.cancel();
      break;
    }
  }
  return out;
}

export function registerPreviewRoutes(app: Hono<AppEnv>) {
  app.post("/api/items/preview", requireDevice, async (c) => {
    const body = await readJson(c, PreviewReq);
    if (!body || !isPublicHttpsUrl(body.url)) return c.json({ error: "invalid" }, 400);
    const res = await safeFetch(c.get("deps").fetch, body.url, {
      headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (compatible; wishlist-preview/1.0)" },
    });
    let meta: { title?: string; image?: string } = {};
    let priceUah: number | undefined;
    if (res && (res.headers.get("content-type") ?? "").includes("html")) {
      const html = await headText(res, 1024 * 1024).catch(() => "");
      meta = parseMeta(html, body.url);
      priceUah = parsePrice(html);
    }
    return c.json({
      ...(meta.title ? { title: meta.title.slice(0, 120) } : {}),
      ...(meta.image ? { imageUrl: meta.image } : {}),
      ...(priceUah !== undefined ? { priceUah } : {}),
      links: [body.url],
    });
  });
}
