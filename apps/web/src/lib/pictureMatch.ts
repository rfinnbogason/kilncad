import { shapeField, shrinkRaster, type RasterPart, type RasterPixels } from "@/lib/rasterTrace";

/*
 * How well the design's outline matches a straight-on photo of the part (the in-editor Claude chat
 * copying a real part): the bodies seen from one side as a silhouette, the photo's part as another,
 * scaled to the same width and laid over each other. The answer is a number, the proportions of both
 * and where they differ, so a copy is judged by measurement rather than by eye.
 */

export const MATCH_VIEWS = ["top", "front", "back", "left", "right"] as const;
export type MatchView = (typeof MATCH_VIEWS)[number];

export type MatchMesh = { vertices: ReadonlyArray<readonly [number, number, number]>; faces: ReadonlyArray<readonly [number, number, number]> };

/** Which pixels of a picture belong to the part: true where they do. */
export type Mask = { width: number; height: number; data: Uint8Array };

export type MaskOptions = { part?: RasterPart; threshold?: number; color?: { r: number; g: number; b: number } };

/** How many cells the comparison has across the part. */
const GRID_ACROSS = 240;
/** A region of the 3 x 3 split is named only when this share of it differs. */
const REGION_NOTICE = 0.04;
/** The default threshold: anything clearly darker than a white background is the part, highlights included. */
export const DEFAULT_MATCH_THRESHOLD = 0.15;

/**
 * A point of the design (x right, y up, z toward the front) as seen from `view`, in picture
 * directions: across to the right, then down.
 */
export function viewPoint([x, y, z]: readonly [number, number, number], view: MatchView): [number, number] {
  switch (view) {
    case "top":
      return [x, z];
    case "front":
      return [x, -y];
    case "back":
      return [-x, -y];
    case "right":
      return [-z, -y];
    case "left":
      return [z, -y];
  }
}

/** The part of a picture as a mask: the dark part by default, or the light part, or the pixels near a colour. */
export function pictureMask(source: RasterPixels, options: MaskOptions = {}): Mask {
  const pixels = shrinkRaster(source, 600);
  const threshold = Math.min(0.95, Math.max(0.05, options.threshold ?? DEFAULT_MATCH_THRESHOLD));
  const field = shapeField(pixels, options.part ?? "dark", false, options.color);
  const gridWidth = pixels.width + 2;
  const data = new Uint8Array(pixels.width * pixels.height);
  for (let y = 0; y < pixels.height; y += 1) {
    for (let x = 0; x < pixels.width; x += 1) {
      if (field[(y + 1) * gridWidth + x + 1] >= threshold) data[y * pixels.width + x] = 1;
    }
  }
  return { width: pixels.width, height: pixels.height, data };
}

function maskBounds(mask: Mask) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let y = 0; y < mask.height; y += 1) {
    for (let x = 0; x < mask.width; x += 1) {
      if (!mask.data[y * mask.width + x]) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x + 1);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y + 1);
    }
  }
  return Number.isFinite(minX) ? { minX, maxX, minY, maxY } : null;
}

export type MatchResult = {
  /** Overlap over everything either covers, 0 to 1 (1 is the same outline). */
  score: number;
  /** Height (top view: depth) over width, of the photo's part and of the design. */
  photoProportion: number;
  modelProportion: number;
  proportion: string;
  differences: string[];
  /** The overlay in cells: 0 neither, 1 both, 2 the design only, 3 the photo only. */
  overlay: { width: number; height: number; cells: Uint8Array };
};

const REGION_NAMES = [
  ["top left", "top", "top right"],
  ["left", "middle", "right"],
  ["bottom left", "bottom", "bottom right"],
];

/**
 * Compares the outline of `meshes` seen from `view` with the part in `photo`. Both are scaled to the
 * same width and centred across; seen from a side they share their bottom (the part stands on the
 * plate), seen from the top they share their middle.
 */
export function compareSilhouettes(meshes: readonly MatchMesh[], view: MatchView, photo: Mask): MatchResult {
  const projected = meshes.map((mesh) => mesh.vertices.map((vertex) => viewPoint(vertex, view)));
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const points of projected) {
    for (const [u, v] of points) {
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
  }
  if (!Number.isFinite(minU) || maxU - minU < 1e-6) throw new Error("The design has no body to compare");
  const bounds = maskBounds(photo);
  if (!bounds) throw new Error("The picture has no part to compare: try another threshold, part or color");

  const modelWidth = maxU - minU;
  const modelHeight = maxV - minV;
  const mmPerPixel = modelWidth / (bounds.maxX - bounds.minX);
  const photoHeight = (bounds.maxY - bounds.minY) * mmPerPixel;
  // Where the photo's part lies in the design's frame: same left edge, and the same bottom (side) or middle (top).
  const photoTop = view === "top" ? (minV + maxV) / 2 - photoHeight / 2 : maxV - photoHeight;
  const top = Math.min(minV, photoTop);
  const bottom = Math.max(maxV, photoTop + photoHeight);
  const cell = modelWidth / GRID_ACROSS;
  const width = GRID_ACROSS;
  const height = Math.max(1, Math.ceil((bottom - top) / cell));

  // The design, filled triangle by triangle at the cells' centres.
  const model = new Uint8Array(width * height);
  meshes.forEach((mesh, meshIndex) => {
    const points = projected[meshIndex].map(([u, v]) => [(u - minU) / cell, (v - top) / cell] as const);
    for (const [ai, bi, ci] of mesh.faces) {
      const a = points[ai];
      const b = points[bi];
      const c = points[ci];
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(area) < 1e-12) continue;
      const fromX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
      const toX = Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const fromY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
      const toY = Math.min(height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = fromY; y <= toY; y += 1) {
        for (let x = fromX; x <= toX; x += 1) {
          const px = x + 0.5;
          const py = y + 0.5;
          const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
          const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 >= -1e-9 && w1 >= -1e-9 && w2 >= -1e-9) model[y * width + x] = 1;
        }
      }
    }
  });

  const cells = new Uint8Array(width * height);
  const counts = { both: 0, model: 0, photo: 0 };
  const regions = Array.from({ length: 9 }, () => ({ cells: 0, model: 0, photo: 0 }));
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) * cell;
      const v = top + (y + 0.5) * cell - photoTop;
      const px = Math.floor(bounds.minX + u / mmPerPixel);
      const py = Math.floor(bounds.minY + v / mmPerPixel);
      const inPhoto = v >= 0 && v < photoHeight && px >= 0 && px < photo.width && py >= 0 && py < photo.height && photo.data[py * photo.width + px] === 1;
      const inModel = model[y * width + x] === 1;
      const region = regions[Math.min(2, Math.floor((y / height) * 3)) * 3 + Math.min(2, Math.floor((x / width) * 3))];
      region.cells += 1;
      if (inModel && inPhoto) {
        cells[y * width + x] = 1;
        counts.both += 1;
      } else if (inModel) {
        cells[y * width + x] = 2;
        counts.model += 1;
        region.model += 1;
      } else if (inPhoto) {
        cells[y * width + x] = 3;
        counts.photo += 1;
        region.photo += 1;
      }
    }
  }

  const covered = counts.both + counts.model + counts.photo;
  const score = covered ? counts.both / covered : 0;
  const photoProportion = (bounds.maxY - bounds.minY) / (bounds.maxX - bounds.minX);
  const modelProportion = modelHeight / modelWidth;
  const tall = view === "top" ? "deep" : "tall";
  const off = modelProportion / photoProportion - 1;
  const proportion = Math.abs(off) < 0.03
    ? `The design is as ${tall} for its width as the photo's part (${round(modelProportion)}).`
    : `The design is ${Math.round(Math.abs(off) * 100)}% too ${off > 0 ? tall : view === "top" ? "shallow" : "short"} for its width: ${round(modelProportion)} against the photo's ${round(photoProportion)} (${tall} / wide).`;
  const differences: string[] = [];
  regions.forEach((region, index) => {
    const name = REGION_NAMES[Math.floor(index / 3)][index % 3];
    const extra = region.model / Math.max(1, region.cells);
    const missing = region.photo / Math.max(1, region.cells);
    if (extra >= REGION_NOTICE) differences.push(`${name}: the design has material the photo does not (${Math.round(extra * 100)}% of that area)`);
    if (missing >= REGION_NOTICE) differences.push(`${name}: the photo has material the design lacks (${Math.round(missing * 100)}% of that area)`);
  });
  return { score: round(score), photoProportion: round(photoProportion), modelProportion: round(modelProportion), proportion, differences, overlay: { width, height, cells } };
}

function round(value: number) {
  return Math.round(value * 1000) / 1000;
}

/** The overlay as RGBA pixels: both grey, the design only red, the photo only blue, nothing white. */
export function overlayPixels(overlay: MatchResult["overlay"]): Uint8ClampedArray {
  const colors = [
    [255, 255, 255],
    [90, 90, 90],
    [220, 40, 40],
    [40, 90, 230],
  ];
  const data = new Uint8ClampedArray(overlay.width * overlay.height * 4);
  overlay.cells.forEach((value, index) => {
    const [r, g, b] = colors[value];
    data.set([r, g, b, 255], index * 4);
  });
  return data;
}
