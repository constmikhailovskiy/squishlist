import { LIMITS } from "../shared/schemas";
import { safeFetch } from "./preview";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

/** Розширення файлу для дозволеного типу картинки, або null. */
export const extFor = (type: string): string | null => TYPES[type.split(";")[0]?.trim().toLowerCase() ?? ""] ?? null;

/** Співвідношення сторін не крайнє за 1:2 і 2:1: ширшу сторону вкорочуємо. */
export function clampRatio(w: number, h: number): { w: number; h: number } {
  if (h > 2 * w) return { w, h: 2 * w };
  if (w > 2 * h) return { w: 2 * h, h };
  return { w, h };
}

/** Читає тіло не більше max байтів; null, якщо довше. */
async function readCapped(res: Response, max: number): Promise<Uint8Array | null> {
  if (Number(res.headers.get("content-length") ?? "0") > max) return null;
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

/**
 * Копіює картинку магазину до R2 під ключем `${keyBase}.${ext}`.
 * null — якщо адреса не https, це не картинка, вона завелика або мережа відмовила: позиція тоді просто без картинки.
 */
export async function storeRemoteImage(
  bucket: R2Bucket,
  fetcher: typeof fetch,
  url: string,
  keyBase: string,
): Promise<string | null> {
  try {
    const res = await safeFetch(fetcher, url, { headers: { accept: "image/*" } });
    if (!res) return null;
    const type = res.headers.get("content-type") ?? "";
    const ext = extFor(type);
    if (!ext) return null;
    const body = await readCapped(res, LIMITS.image);
    if (!body) return null;
    const key = `${keyBase}.${ext}`;
    await bucket.put(key, body, { httpMetadata: { contentType: type.split(";")[0]!.trim() } });
    return key;
  } catch {
    return null;
  }
}
