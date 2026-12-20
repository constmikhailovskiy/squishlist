import { LIMITS } from "../shared/schemas";

/** Обрізані, малими літерами, без порожніх і повторів. Повертає null, якщо їх забагато. */
export function normalizeTags(tags: string[]): string[] | null {
  const out = [...new Set(tags.map((t) => t.trim().toLocaleLowerCase("uk")).filter(Boolean))];
  return out.length > LIMITS.tags ? null : out;
}
