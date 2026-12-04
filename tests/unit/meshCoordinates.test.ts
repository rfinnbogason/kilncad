import { describe, expect, it } from "vitest";
import { kilnToZUp, zUpToKiln } from "@/lib/meshCoordinates";

describe("mesh coordinate conventions", () => {
  it("maps slicer Z-up coordinates to Kiln Y-up and back", () => {
    const slicerPoint: [number, number, number] = [12, 34, 56];
    const kilnPoint = zUpToKiln(slicerPoint);

    expect(kilnPoint).toEqual([12, 56, -34]);
    expect(kilnToZUp(kilnPoint)).toEqual(slicerPoint);
  });
});
