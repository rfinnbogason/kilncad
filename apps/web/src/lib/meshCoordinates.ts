export type MeshPoint = readonly [number, number, number];

/** Maps the Z-up coordinate convention used by slicers/CAD files into Kiln's Y-up scene. */
export function zUpToKiln([x, y, z]: MeshPoint): [number, number, number] {
  return [x, z, -y];
}

/** Maps Kiln's Y-up scene into the Z-up coordinate convention expected by slicers. */
export function kilnToZUp([x, y, z]: MeshPoint): [number, number, number] {
  return [x, -z, y];
}
