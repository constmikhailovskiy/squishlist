import type { Picture } from "../../shared/types";

export const ROW_PX = 8;
export const GAP_PX = 16;
/** Відступ під плиткою. */
export const TILE_GAP_PX = 44;

const SHAPES = [3 / 4, 1, 4 / 3] as const;

/** Простий стабільний хеш рядка (FNV-1a). */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Ширина / висота плитки. Фото магазину — як є; згенерована чи порожня — одна з трьох форм за id. */
export function tileAspect(item: { id: string; wantMost: boolean; image: Picture | null }): number {
  if (item.image?.kind === "preview") {
    const r = item.image.w / item.image.h;
    // «Найбільше хочу» займає дві колонки: висока картинка там була б на пів екрана, тож обрізаємо до ≥ 4:3.
    return item.wantMost ? Math.max(r, 4 / 3) : r;
  }
  if (item.wantMost) return 4 / 3;
  return SHAPES[hash(item.id) % SHAPES.length]!;
}

/** Скільки 8-піксельних рядків займає плитка: картинка + підпис + відступ знизу. */
export function rowSpan(colWidth: number, aspect: number, captionHeight: number, rowPx = ROW_PX, gapPx = GAP_PX): number {
  return Math.ceil((colWidth / aspect + captionHeight + gapPx) / rowPx);
}

/** Відстань між колонками. */
export function columnGap(width: number): number {
  return width >= 720 ? 32 : GAP_PX;
}

export function columns(width: number): 2 | 3 | 4 {
  return width >= 1100 ? 4 : width >= 720 ? 3 : 2;
}
