import { describe, expect, it } from "vitest";
import { viewItems } from "../../worker/visibility";
import type { Item } from "../../shared/types";

const item = (id: string): Item => ({
  id, title: id, note: "", links: ["https://x.example"], tags: [], wantMost: false, imageHint: "", image: null, hasPreview: false, priceUah: null, position: 1,
});
const items = [item("a"), item("b"), item("c")];
const reservations = [{ itemId: "a", byHash: "anna" }, { itemId: "b", byHash: "bohdan" }];

describe("viewItems", () => {
  it("gives the owner no status key on any item, even reserved ones", () => {
    const out = viewItems(items, reservations, "owner", "owner");
    expect(out).toHaveLength(3);
    for (const i of out) expect("status" in i).toBe(false);
    expect(out).toEqual(items);
  });

  it("shows a visitor their own reservation as mine and others as reserved", () => {
    const out = viewItems(items, reservations, "anna", "owner") as { id: string; status: string }[];
    expect(out.map((i) => [i.id, i.status])).toEqual([["a", "mine"], ["b", "reserved"], ["c", "available"]]);
  });

  it("shows a visitor without a device key only reserved and available", () => {
    const out = viewItems(items, reservations, null, "owner") as { status: string }[];
    expect(out.map((i) => i.status)).toEqual(["reserved", "reserved", "available"]);
  });
});
