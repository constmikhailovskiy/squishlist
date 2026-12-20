import { describe, expect, it } from "vitest";
import { allTags, orderByTags } from "../../src/lib/order";

const it_ = (id: string, position: number, tags: string[]) => ({ id, position, tags });
const items = [it_("a", 1, ["books"]), it_("b", 2, []), it_("c", 3, ["desk", "books"]), it_("d", 4, ["desk"]), it_("e", 5, ["books"])];
const ids = (r: { item: { id: string } }[]) => r.map((x) => x.item.id);

describe("orderByTags", () => {
  it("keeps the owner's order when nothing is selected", () => {
    const r = orderByTags([...items].reverse(), []);
    expect(ids(r)).toEqual(["a", "b", "c", "d", "e"]);
    expect(r.every((x) => x.matches === 0)).toBe(true);
  });

  it("puts items matching more selected tags first, ties in owner order, non-matches last", () => {
    const r = orderByTags(items, ["desk", "books"]);
    expect(ids(r)).toEqual(["c", "a", "d", "e", "b"]);
    expect(r.map((x) => x.matches)).toEqual([2, 1, 1, 1, 0]);
  });

  it("ignores a selected tag no item has", () => {
    expect(ids(orderByTags(items, ["garden"]))).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("allTags", () => {
  it("lists tags by how often they appear, then by name", () => {
    expect(allTags([...items, it_("f", 6, ["авто"]), it_("g", 7, ["ялинка"])])).toEqual(["books", "desk", "авто", "ялинка"]);
  });
});
