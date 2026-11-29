// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { DepthMap } from "../src/depth/map";
import { DEFAULT_PICK_WIDTH, DEPTH_RANGE_DEFAULTS, depthRangeCoverage, normaliseDepthRange, pickDepthRange } from "../src/depth-range";

/** A map whose rows run from `top` at the top to `bottom` at the bottom. */
function ramp(width: number, height: number, top: number, bottom: number): DepthMap {
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) data.fill(top + ((bottom - top) * y) / (height - 1), y * width, (y + 1) * width);
  return { width, height, data };
}

const flat = (v: number): DepthMap => ({ width: 8, height: 6, data: new Float32Array(48).fill(v) });

describe("a depth range's values", () => {
  it("start as the whole range, so a new component covers the photo until it is narrowed", () => {
    expect(normaliseDepthRange({})).toEqual(DEPTH_RANGE_DEFAULTS);
    expect(DEPTH_RANGE_DEFAULTS).toMatchObject({ far: 0, near: 1 });
  });

  it("are clamped to 0..1, with the far edge never past the near one", () => {
    expect(normaliseDepthRange({ far: -1, near: 3, farFalloff: 2, nearFalloff: -0.5 })).toEqual({ far: 0, near: 1, farFalloff: 1, nearFalloff: 0 });
    expect(normaliseDepthRange({ far: 0.8, near: 0.3 })).toMatchObject({ far: 0.3, near: 0.3 });
  });

  it("drop anything that isn't a number, and keep a well-formed pick", () => {
    expect(normaliseDepthRange({ far: "x", near: null, pick: { u: 0.2, v: 0.4 } })).toEqual({ ...DEPTH_RANGE_DEFAULTS, pick: { u: 0.2, v: 0.4 } });
    expect(normaliseDepthRange({ pick: { u: "a", v: 1 } })).toEqual(DEPTH_RANGE_DEFAULTS);
  });
});

describe("a depth range's coverage", () => {
  it("is as large as the depth map, one byte per texel, rows from the top as the map's are", () => {
    const map = ramp(4, 5, 0, 1);
    const c = depthRangeCoverage(map, normaliseDepthRange({ far: 0.9, near: 1, farFalloff: 0, nearFalloff: 0 }));
    expect([c.width, c.height, c.data.length]).toEqual([4, 5, 20]);
    expect([...c.data.subarray(0, 4)]).toEqual([0, 0, 0, 0]);
    expect([...c.data.subarray(16, 20)]).toEqual([255, 255, 255, 255]);
  });

  it("covers everything at the whole range", () => {
    const c = depthRangeCoverage(ramp(3, 9, 0, 1), DEPTH_RANGE_DEFAULTS);
    expect(c.data.every((b) => b === 255)).toBe(true);
  });

  it("covers fully inside the range and not at all a falloff beyond it", () => {
    const v = normaliseDepthRange({ far: 0.4, near: 0.6, farFalloff: 0.1, nearFalloff: 0.1 });
    expect(depthRangeCoverage(flat(0.5), v).data[0]).toBe(255);
    expect(depthRangeCoverage(flat(0.29), v).data[0]).toBe(0);
    expect(depthRangeCoverage(flat(0.71), v).data[0]).toBe(0);
  });

  it("fades smoothly across each falloff, as the luminance range does", () => {
    const v = normaliseDepthRange({ far: 0.4, near: 0.6, farFalloff: 0.2, nearFalloff: 0.1 });
    expect(depthRangeCoverage(flat(0.3), v).data[0]).toBe(128);
    expect(depthRangeCoverage(flat(0.65), v).data[0]).toBe(128);
    const quarter = depthRangeCoverage(flat(0.25), v).data[0];
    expect(quarter).toBeGreaterThan(0);
    expect(quarter).toBeLessThan(128);
  });

  it("has a hard edge with no falloff", () => {
    const v = normaliseDepthRange({ far: 0.4, near: 0.6, farFalloff: 0, nearFalloff: 0 });
    expect(depthRangeCoverage(flat(0.4), v).data[0]).toBe(255);
    expect(depthRangeCoverage(flat(0.399), v).data[0]).toBe(0);
    expect(depthRangeCoverage(flat(0.601), v).data[0]).toBe(0);
  });
});

describe("picking a depth on the photo", () => {
  it("centres a range on the depth clicked, narrowing the whole range to the pick width", () => {
    const next = pickDepthRange(flat(0.7), DEPTH_RANGE_DEFAULTS, { u: 0.5, v: 0.5, alt: false, shift: false });
    expect(next.far).toBeCloseTo(0.7 - DEFAULT_PICK_WIDTH / 2, 4);
    expect(next.near).toBeCloseTo(0.7 + DEFAULT_PICK_WIDTH / 2, 4);
    expect(next.pick).toEqual({ u: 0.5, v: 0.5 });
  });

  it("keeps a range's width when it was already narrowed, and its falloffs", () => {
    const start = normaliseDepthRange({ far: 0.1, near: 0.4, farFalloff: 0.05, nearFalloff: 0.2 });
    const next = pickDepthRange(flat(0.6), start, { u: 0.2, v: 0.3, alt: false, shift: false });
    expect(next.near - next.far).toBeCloseTo(0.3, 4);
    expect(next.near).toBeCloseTo(0.75, 4);
    expect([next.farFalloff, next.nearFalloff]).toEqual([0.05, 0.2]);
  });

  it("reads the depth where the photo was clicked", () => {
    const map = ramp(10, 101, 0, 1);
    const top = pickDepthRange(map, DEPTH_RANGE_DEFAULTS, { u: 0.5, v: 0.1, alt: false, shift: false });
    const bottom = pickDepthRange(map, DEPTH_RANGE_DEFAULTS, { u: 0.5, v: 0.9, alt: false, shift: false });
    expect((top.near + top.far) / 2).toBeCloseTo(0.1, 1);
    expect((bottom.near + bottom.far) / 2).toBeCloseTo(0.9, 1);
  });

  it("stays inside 0..1 near the ends", () => {
    const next = pickDepthRange(flat(0.99), DEPTH_RANGE_DEFAULTS, { u: 0.5, v: 0.5, alt: false, shift: false });
    expect(next.near).toBe(1);
    expect(next.near - next.far).toBeCloseTo(DEFAULT_PICK_WIDTH, 4);
  });

  it("with Shift, widens the range to take in the depth clicked", () => {
    const start = normaliseDepthRange({ far: 0.4, near: 0.5 });
    expect(pickDepthRange(flat(0.8), start, { u: 0.5, v: 0.5, alt: false, shift: true })).toMatchObject({ far: 0.4, near: 0.8 });
    expect(pickDepthRange(flat(0.1), start, { u: 0.5, v: 0.5, alt: false, shift: true })).toMatchObject({ far: 0.1, near: 0.5 });
  });
});
