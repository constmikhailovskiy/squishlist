const UAH = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 0 });

/** «12 500 ₴» з українським групуванням розрядів. */
export const formatUah = (n: number): string => `${UAH.format(n)} ₴`;

/** Ціна з поля вводу: лише цифри (пробіли можна), 1…10 000 000. Порожньо чи інакше — null. */
export function priceFromInput(s: string): number | null {
  const digits = s.replace(/[\s  ]/g, "");
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  return n >= 1 && n <= 10_000_000 ? n : null;
}
