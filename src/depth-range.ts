// Lens Blur, a Safelight extension (GPL-3.0-or-later).
// The Depth Range mask component: what lies between two depths, with a soft
// falloff beyond each, over the same depth the blur draws with. Its values
// are disparity (0 the farthest, 1 the nearest), as the focal range's are.

import type { DepthMap } from "./depth/map";
import { bandAround, round4, samplesIn } from "./model";
import type { MaskComponentPoint, MaskCoverageBitmap } from "./safelight";

export const DEPTH_KIND = "depth";

export type DepthRangeValues = {
  far: number;
  near: number;
  farFalloff: number;
  nearFalloff: number;
  /** Where the range was last picked on the photo, 0 to 1 across the source. */
  pick?: { u: number; v: number };
};

export const DEPTH_RANGE_DEFAULTS: Readonly<DepthRangeValues> = Object.freeze({ far: 0, near: 1, farFalloff: 0.1, nearFalloff: 0.1 });

/** How wide a range a pick makes when the range still spans every depth. */
export const DEFAULT_PICK_WIDTH = 0.1;

/** Half the side of the square a pick reads its depth over, as a share of the source's width. */
const PICK_RADIUS = 0.006;

const unit = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;

export function normaliseDepthRange(values: Readonly<Record<string, unknown>>): DepthRangeValues {
  const near = unit(values.near, DEPTH_RANGE_DEFAULTS.near);
  const out: DepthRangeValues = {
    far: Math.min(near, unit(values.far, DEPTH_RANGE_DEFAULTS.far)),
    near,
    farFalloff: unit(values.farFalloff, DEPTH_RANGE_DEFAULTS.farFalloff),
    nearFalloff: unit(values.nearFalloff, DEPTH_RANGE_DEFAULTS.nearFalloff),
  };
  const pick = values.pick as { u?: unknown; v?: unknown } | null | undefined;
  if (typeof pick?.u === "number" && typeof pick.v === "number" && Number.isFinite(pick.u) && Number.isFinite(pick.v)) out.pick = { u: pick.u, v: pick.v };
  return out;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** The range's coverage of `map`, texel for texel, with Masking's luminance
 *  range ramps at each end. */
export function depthRangeCoverage(map: DepthMap, range: DepthRangeValues): MaskCoverageBitmap {
  const farF = Math.max(range.farFalloff, 1e-4);
  const nearF = Math.max(range.nearFalloff, 1e-4);
  const data = new Uint8Array(map.data.length);
  for (let i = 0; i < data.length; i++) {
    const d = map.data[i];
    const m = smoothstep(range.far - farF, range.far, d) * (1 - smoothstep(range.near, range.near + nearF, d));
    data[i] = Math.round(m * 255);
  }
  return { width: map.width, height: map.height, data };
}

/** The range after a click at `p`: centred on the depth there, keeping its
 *  width, or with Shift widened to take that depth in. */
export function pickDepthRange(map: DepthMap, range: DepthRangeValues, p: MaskComponentPoint): DepthRangeValues {
  const ry = PICK_RADIUS * (map.width / map.height);
  const samples = samplesIn(map, p.u - PICK_RADIUS, p.v - ry, p.u + PICK_RADIUS, p.v + ry).sort((a, b) => a - b);
  const d = samples[Math.floor(samples.length / 2)];
  if (d === undefined) return range;
  const pick = { u: p.u, v: p.v };
  if (p.shift) return { ...range, far: Math.min(range.far, round4(d)), near: Math.max(range.near, round4(d)), pick };
  const width = range.near - range.far;
  const band = bandAround(d, width >= 0.999 ? DEFAULT_PICK_WIDTH : width);
  return { ...range, far: band.far, near: band.near, pick };
}
