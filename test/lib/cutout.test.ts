import { describe, expect, it } from "vitest";
import { isCutout } from "../../src/lib/cutout";

const N = 16;
type Px = [number, number, number, number];
/** Квадрат N×N: колір краю й колір середини. */
function image(edge: (x: number, y: number) => Px, inside: Px = [200, 40, 20, 255]) {
  const data = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const onEdge = x === 0 || y === 0 || x === N - 1 || y === N - 1;
      data.set(onEdge ? edge(x, y) : inside, (y * N + x) * 4);
    }
  return data;
}

describe("isCutout", () => {
  it("accepts a product on white, including slightly grey JPEG white", () => {
    expect(isCutout(image(() => [255, 255, 255, 255]), N, N)).toBe(true);
    expect(isCutout(image(() => [247, 248, 246, 255]), N, N)).toBe(true);
  });

  it("accepts a transparent background", () => {
    expect(isCutout(image(() => [0, 0, 0, 0]), N, N)).toBe(true);
  });

  it("forgives a few pixels where the product touches the edge", () => {
    expect(isCutout(image((x, y) => (y === N - 1 && x > 5 && x < 10 ? [30, 30, 30, 255] : [255, 255, 255, 255])), N, N)).toBe(true);
  });

  it("refuses room photos, coloured and light grey backgrounds, and one white side", () => {
    expect(isCutout(image(() => [120, 90, 70, 255]), N, N)).toBe(false);
    expect(isCutout(image(() => [255, 250, 210, 255]), N, N)).toBe(false);
    expect(isCutout(image(() => [232, 232, 232, 255]), N, N)).toBe(false);
    expect(isCutout(image((_, y) => (y === 0 ? [255, 255, 255, 255] : [90, 90, 90, 255])), N, N)).toBe(false);
  });

  it("refuses an empty picture", () => {
    expect(isCutout(new Uint8ClampedArray(0), 0, 0)).toBe(false);
  });
});
