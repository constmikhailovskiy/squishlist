import { describe, expect, it } from "vitest";
import { columns, rowSpan, tileAspect } from "../../src/lib/masonry";

describe("tileAspect", () => {
  it("follows the shop picture", () => {
    expect(tileAspect({ id: "x", wantMost: false, image: { url: "", kind: "preview", w: 800, h: 1000 } })).toBe(0.8);
  });

  it("keeps want-most shop photos at least 4:3 wide, so a double-width tile never towers", () => {
    expect(tileAspect({ id: "x", wantMost: true, image: { url: "", kind: "preview", w: 600, h: 800 } })).toBe(4 / 3);
    expect(tileAspect({ id: "x", wantMost: true, image: { url: "", kind: "preview", w: 1800, h: 900 } })).toBe(2);
  });

  it("makes want-most tiles wide and picks a stable shape for generated ones", () => {
    const gen = { url: "", kind: "generated" as const, w: 1024, h: 1024 };
    expect(tileAspect({ id: "x", wantMost: true, image: gen })).toBe(4 / 3);
    const shapes = new Set(["a1", "b2", "c3", "d4", "e5", "f6", "g7", "h8"].map((id) => tileAspect({ id, wantMost: false, image: gen })));
    for (const s of shapes) expect([3 / 4, 1, 4 / 3]).toContain(s);
    expect(shapes.size).toBeGreaterThan(1);
    expect(tileAspect({ id: "a1", wantMost: false, image: null })).toBe(tileAspect({ id: "a1", wantMost: false, image: null }));
  });
});

describe("rowSpan", () => {
  it("counts 8px rows for the picture, the hang tag and the gap", () => {
    expect(rowSpan(300, 1, 0)).toBe(40);
    expect(rowSpan(300, 0.5, 80)).toBe(87);
  });
});

describe("columns", () => {
  it("is 2 on phones, 3 from 720px, 4 from 1100px", () => {
    expect(columns(375)).toBe(2);
    expect(columns(800)).toBe(3);
    expect(columns(1200)).toBe(4);
  });
});
