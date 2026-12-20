import type { Item, Status, VisitorItem } from "../shared/types";

export type ReservationRef = { itemId: string; byHash: string };

/**
 * Єдине місце, де вирішується, хто бачить бронювання.
 * Власник отримує позиції як є — без ключа status узагалі, тож нема чого «сховати в CSS».
 */
export function viewItems(
  items: Item[],
  reservations: ReservationRef[],
  viewerHash: string | null,
  ownerHash: string,
): Item[] | VisitorItem[] {
  if (viewerHash === ownerHash) return items;
  const by = new Map(reservations.map((r) => [r.itemId, r.byHash]));
  return items.map((i): VisitorItem => {
    const who = by.get(i.id);
    const status: Status = who === undefined ? "available" : who === viewerHash ? "mine" : "reserved";
    return { ...i, status };
  });
}
