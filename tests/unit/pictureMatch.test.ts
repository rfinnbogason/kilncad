import { describe, expect, it } from "vitest";
import { compareSilhouettes, pictureMask, viewPoint, type MatchMesh } from "@/lib/pictureMatch";
import { revolveTraceProfile, tracedRegionOutlines } from "@/lib/sketchImageTrace";

/** A picture of `width` x `height` pixels, black where `inside(x, y)`, white elsewhere. */
function picture(width: number, height: number, inside: (x: number, y: number) => boolean) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) data.set(inside(x, y) ? [0, 0, 0, 255] : [255, 255, 255, 255], (y * width + x) * 4);
  }
  return { width, height, data };
}

/** A box from (x0, 0, z0) to (x1, height, z1) as triangles. */
function box(x0: number, x1: number, height: number, z0: number, z1: number): MatchMesh {
  const vertices: [number, number, number][] = [
    [x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1],
    [x0, height, z0], [x1, height, z0], [x1, height, z1], [x0, height, z1],
  ];
  const faces: [number, number, number][] = [
    [0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6],
    [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2],
    [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0],
  ];
  return { vertices, faces };
}

describe("matching the design's outline with a photo of the part", () => {
  it("sees the design from each side as the photo would", () => {
    expect(viewPoint([1, 2, 3], "top")).toEqual([1, 3]);
    expect(viewPoint([1, 2, 3], "front")).toEqual([1, -2]);
    expect(viewPoint([1, 2, 3], "right")).toEqual([-3, -2]);
  });

  it("scores a box against a photo of the same proportions as a match", () => {
    // 100 wide, 50 tall from the front; the photo shows a black block twice as wide as tall.
    const photo = pictureMask(picture(300, 200, (x, y) => x >= 50 && x < 250 && y >= 60 && y < 160));
    const result = compareSilhouettes([box(-50, 50, 50, -20, 20)], "front", photo);
    expect(result.score).toBeGreaterThan(0.95);
    expect(result.differences).toEqual([]);
    expect(result.proportion).toContain("as tall");
  });

  it("says a design that is too tall, and where", () => {
    const photo = pictureMask(picture(300, 200, (x, y) => x >= 50 && x < 250 && y >= 100 && y < 160));
    const result = compareSilhouettes([box(-50, 50, 50, -20, 20)], "front", photo);
    expect(result.score).toBeLessThan(0.7);
    expect(result.proportion).toContain("too tall");
    expect(result.differences.some((line) => line.startsWith("top") && line.includes("the design has material"))).toBe(true);
    expect(result.differences.some((line) => line.includes("the photo has material"))).toBe(false);
  });

  it("finds material the photo has and the design lacks", () => {
    // The photo has a lug on the right; the design is a plain block.
    const photo = pictureMask(picture(300, 200, (x, y) => (x >= 50 && x < 230 && y >= 60 && y < 160) || (x >= 230 && x < 250 && y >= 120 && y < 160)));
    const result = compareSilhouettes([box(-50, 50, 50, -20, 20)], "front", photo);
    expect(result.differences.some((line) => line.includes("right") && line.includes("the design has material"))).toBe(true);
  });

  it("refuses a photo with no part in it", () => {
    expect(() => compareSilhouettes([box(-5, 5, 5, -5, 5)], "front", pictureMask(picture(20, 20, () => false)))).toThrow(/no part/);
  });
});

describe("tracing a side view of a round part", () => {
  // A cap seen from the side: a 100 x 40 px body with a 40 x 10 px knob on top, on a 200 x 100 picture 200 mm wide.
  const side = picture(200, 100, (x, y) => (x >= 50 && x < 150 && y >= 50 && y < 90) || (x >= 80 && x < 120 && y >= 40 && y < 50));
  const frame = { width: 200, depth: 100, pixelWidth: 200, pixelHeight: 100 };

  it("keeps the left half of the outline about its middle, with the axis at 0", () => {
    const section = revolveTraceProfile(frame, side, {}, "t");
    expect(section.axis).toBeCloseTo(0, 0);
    expect(section.radius).toBeGreaterThan(48);
    expect(section.radius).toBeLessThan(52);
    expect(section.bottom - section.top).toBeGreaterThan(48);
    expect(section.bottom - section.top).toBeLessThan(52);
    expect(Math.max(...section.points.map((point) => point.x))).toBe(0);
    expect(section.points.filter((point) => point.x === 0).length).toBeGreaterThanOrEqual(2);
  });

  it("keeps the axis in the body's middle and does not turn a lug on one side into a ring", () => {
    // The same body with a 20 px lug sticking out on the left, low down.
    const lugged = picture(200, 100, (x, y) => (x >= 50 && x < 150 && y >= 50 && y < 90) || (x >= 80 && x < 120 && y >= 40 && y < 50) || (x >= 30 && x < 50 && y >= 70 && y < 85));
    const section = revolveTraceProfile(frame, lugged, {}, "t");
    expect(section.axis).toBeCloseTo(0, 0);
    expect(section.side).toBe("right");
    expect(section.radius).toBeLessThan(52);
    expect(Math.max(...section.points.map((point) => point.x))).toBe(0);
  });

  it("turns only the part of the picture a region leaves", () => {
    const section = revolveTraceProfile(frame, side, {}, "t", { left: 0, top: 0.5, right: 1, bottom: 1 });
    expect(section.bottom - section.top).toBeLessThan(42);
    const outlines = tracedRegionOutlines(frame, side, {}, { left: 0, top: 0.5, right: 1, bottom: 1 });
    const zs = outlines.flat().map((point) => point.z);
    // The body's bottom stays where it lies on the picture: 90 px down, 40 mm below the middle.
    expect(Math.max(...zs)).toBeGreaterThan(38);
    expect(Math.max(...zs)).toBeLessThan(42);
  });
});
