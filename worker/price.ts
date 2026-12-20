import { attrs } from "./html";

export const MAX_PRICE_UAH = 10_000_000;

/**
 * Число з тексту магазину в цілих гривнях (округлено), або null.
 * «1 299,00», «1299.00», «1,299.00», «1.299,50» — усе читається правильно.
 */
export function readUah(raw: unknown): number | null {
  let n: number;
  if (typeof raw === "number") n = raw;
  else if (typeof raw === "string") {
    let s = raw.replace(/[\s  ]/g, "");
    const comma = s.lastIndexOf(",");
    const dot = s.lastIndexOf(".");
    if (comma >= 0 && dot >= 0) {
      // Обидва роздільники: десятковий — той, що останній.
      s = comma > dot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    } else if (comma >= 0) {
      // Лише кома: «1,299» — тисячі, «1299,50» — копійки.
      s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
    }
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    n = Number(s);
  } else return null;
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n);
  return r >= 1 && r <= MAX_PRICE_UAH ? r : null;
}

const isUah = (c: unknown) => typeof c === "string" && c.trim().toUpperCase() === "UAH";

/** Обходить JSON-LD і збирає ціни в гривнях з усіх пропозицій (Offer, AggregateOffer). */
function collectLd(node: unknown, out: number[]): void {
  if (Array.isArray(node)) {
    for (const n of node) collectLd(n, out);
    return;
  }
  if (!node || typeof node !== "object") return;
  const o = node as Record<string, unknown>;
  if (isUah(o.priceCurrency)) {
    const p = readUah(o.lowPrice ?? o.price);
    if (p !== null) out.push(p);
  }
  for (const v of Object.values(o)) if (v && typeof v === "object") collectLd(v, out);
}

/** Ціна в гривнях зі сторінки товару, або undefined. Інші валюти й ціни без валюти — ні. */
export function parsePrice(html: string): number | undefined {
  // 1. Open Graph
  const meta: Record<string, string> = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const k = (a.property ?? a.name ?? "").toLowerCase();
    if (k && a.content !== undefined && !(k in meta)) meta[k] = a.content;
  }
  const amount = meta["product:price:amount"] ?? meta["og:price:amount"];
  const currency = meta["product:price:currency"] ?? meta["og:price:currency"];
  if (amount !== undefined && isUah(currency)) {
    const p = readUah(amount);
    if (p !== null) return p;
  }
  // 2. JSON-LD: найменша ціна в гривнях
  const found: number[] = [];
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      collectLd(JSON.parse(m[1] ?? ""), found);
    } catch {
      /* зламаний JSON-LD — просто пропускаємо */
    }
  }
  if (found.length) return Math.min(...found);
  // 3. Мікророзмітка: itemprop="price" і itemprop="priceCurrency"
  let price: string | undefined;
  let cur: string | undefined;
  for (const m of html.matchAll(/<[a-z]+\b[^>]*\bitemprop\s*=[^>]*>/gi)) {
    const a = attrs(m[0]);
    if (a.itemprop === "price" && price === undefined) price = a.content;
    if (a.itemprop === "pricecurrency" || a.itemprop === "priceCurrency") cur ??= a.content;
  }
  if (price !== undefined && isUah(cur)) return readUah(price) ?? undefined;
  return undefined;
}
