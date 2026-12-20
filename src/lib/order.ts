/**
 * Порядок для відвідувача: без вибраних тегів — як у власника;
 * з тегами — спершу ті, що мають більше вибраних тегів, нічия — за порядком власника, без збігів — у кінці.
 */
export function orderByTags<T extends { tags: string[]; position: number }>(
  items: T[],
  selected: string[],
): { item: T; matches: number }[] {
  const want = new Set(selected);
  return items
    .map((item) => ({ item, matches: item.tags.filter((t) => want.has(t)).length }))
    .sort((a, b) => b.matches - a.matches || a.item.position - b.item.position);
}

/** Усі теги списку: частіші першими, далі за абеткою (українською). */
export function allTags(items: { tags: string[] }[]): string[] {
  const n = new Map<string, number>();
  for (const i of items) for (const t of i.tags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n.keys()].sort((a, b) => n.get(b)! - n.get(a)! || a.localeCompare(b, "uk"));
}
