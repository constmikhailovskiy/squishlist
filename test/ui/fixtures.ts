import type { Item } from "../../shared/types";

export const SHARE = "s".repeat(22);
export const KEY = "K".repeat(43);

export const item = (id: string, position: number, over: Partial<Item> = {}): Item => ({
  id,
  title: `Річ ${id}`,
  note: "",
  links: [`https://shop.example/${id}`],
  tags: [],
  wantMost: false,
  imageHint: "",
  image: { url: `/img/prev/${id}.jpg`, kind: "preview", w: 800, h: 1000 },
  hasPreview: true,
  priceUah: null,
  position,
  ...over,
});
