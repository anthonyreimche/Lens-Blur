// The stage as registered, and the GLSL it carries: the per-draw fetch budget
// (what a GPU watchdog sees), the precision guard Mesa's radeonsi needs, and
// decimals on every float constant written out from the model.

import { describe, expect, it } from "vitest";
import { INLINE_GLSL, INLINE_HELPERS, MAX_LEVELS, PASSES, PASS_HELPERS, TAPS } from "../src/glsl";
import { DEPTH_KEY, FOUND_KEY, STAGE_ID, UNIFORM_KEYS, focalRangeDetail } from "../src/params";
import { lensBlurStage } from "../src/stage";
import { fetchBudget, inlineFetches } from "./support/fetch-budget";

const stage = lensBlurStage();

describe("the stage", () => {
  it("works on scene-linear values, on the image as edited up to it", () => {
    expect(stage.id).toBe(STAGE_ID);
    expect(stage.phase).toBe("scene-linear");
    expect(stage.reads).toBe("current");
    expect(stage.space).toEqual({ encoding: "linear", primaries: "rec709" });
    expect(stage.presetScope).toBe("per-image");
  });

  it("declares every value the bag keeps, and the depth map as a texture of each photo's own", () => {
    expect(stage.uniforms.filter((u) => !u.computed).map((u) => u.key)).toEqual([...UNIFORM_KEYS]);
    expect(stage.uniforms.filter((u) => u.computed).map((u) => u.key)).toEqual([FOUND_KEY]);
    expect(stage.textures).toEqual([{ key: DEPTH_KEY, kind: "dynamic", perPhoto: true }]);
  });

  it("rests at amount 0 with the depth view off", () => {
    expect(stage.dormantWhen).toEqual({ amount: 0, view: 0 });
  });

  it("carries on past an edge another extension fills, in the light the copy there was given", () => {
    expect(stage.edgeResult).toEqual({ as: "colour", fade: 0.008 });
  });

  it("draws its passes only from amount 0.5, a pyramid level more for each further point up to the last", () => {
    expect(stage.passes?.map((p) => p.iterations)).toEqual([
      { key: "amount", max: 1 },
      { key: "amount", max: MAX_LEVELS - 1 },
      { key: "amount", max: 1 },
      { key: "amount", max: 1 },
    ]);
  });

  it("keeps the pyramid, so a focus or shape drag draws only the gather again", () => {
    expect(stage.passes?.map((p) => p.keep === true)).toEqual([false, true, false, false]);
    const gatherKeys = stage.passes?.[2].uniforms?.map((u) => u.key);
    expect(gatherKeys).toEqual(["amount", "near", "far", "shape", "boost"]);
    expect(stage.passes?.[1].uniforms ?? []).toEqual([]);
  });

  it("reads the gather's alpha through the host's whole result texel, not a sampler name of its own", () => {
    expect(stage.glsl).toMatch(/\bstageResult4\.a\b/);
    expect(stage.glsl).not.toMatch(/u_\w+_stageResult|stageResultSampler/);
  });
});

describe("the GLSL", () => {
  it("keeps every draw within 41 fetches a pixel, every branch counted", () => {
    const budgets = PASSES.map((p) => fetchBudget(p.glsl, p.helpers));
    expect(budgets).toEqual([25, 5, 2 * TAPS + 8, 10]);
    expect(Math.max(...budgets)).toBeLessThanOrEqual(41);
  });

  it("reads two fetches inline, besides the host's own read of the result", () => {
    expect(inlineFetches(INLINE_GLSL, INLINE_HELPERS)).toBe(2);
  });

  it("leads the pass helpers with highp ints, which the pyramid's index sums need", () => {
    for (const p of PASSES) expect(p.helpers.startsWith("precision highp int;")).toBe(true);
    expect(PASS_HELPERS).toContain("1 << l");
  });

  it("writes every float constant with a decimal point", () => {
    const src = [...PASSES.map((p) => p.glsl + p.helpers), INLINE_HELPERS, INLINE_GLSL].join("\n");
    expect(src).not.toMatch(/\b(?:float|const float)\s+\w+\s*=\s*-?\d+\s*;/);
    expect(src).not.toMatch(/\d\.\d*e[+-]?\d+(?![\d.])/);
    expect(src).not.toMatch(/NaN|Infinity|undefined/);
  });
});

describe("how the values read in History", () => {
  const declared = (key: string) => stage.uniforms.find((u) => u.key === key)?.display;

  it("shows the focal range's edges as the strip's markers do, measured from the near end", () => {
    expect(declared("near")).toEqual({ scale: -100, offset: 100, unit: "%", decimals: 0 });
    expect(declared("far")).toEqual(declared("near"));
    expect(focalRangeDetail({ near: 0.8, far: 0.4 })).toBe("Near 20% · Far 60%");
  });

  it("names the bokeh shapes as the select does", () => {
    expect(declared("shape")).toEqual({ options: ["Circle", "Bubble", "5 blades", "Ring", "Cat eye"] });
  });

  it("carries the same display into the pass that reads the uniform", () => {
    const gather = stage.passes?.find((p) => p.uniforms?.some((u) => u.key === "near"));
    for (const key of ["near", "far", "shape"]) expect(gather?.uniforms?.find((u) => u.key === key)?.display).toEqual(declared(key));
  });
});
