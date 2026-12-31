// Lens Blur, a Safelight extension (GPL-3.0-or-later).
// The processing stage. A lens blurs the light before it reaches the sensor,
// so the stage works on scene-linear values, early in the scene-linear phase,
// on the image as edited up to it (white balance and exposure already
// applied, which commute with a blur anyway). Its passes run only while the
// amount is at least 0.5 (their draw counts are read from it); the depth view
// needs none of them.

import { INLINE_GLSL, INLINE_HELPERS, MAX_LEVELS, PASSES } from "./glsl";
import { DEFAULTS, DEPTH_KEY, FOCAL_EDGE_DISPLAY, FOUND_KEY, RANGES, SHAPES, SHAPE_LABELS, STAGE_ID, type UniformKey } from "./params";
import type { ProcessingStageContribution, UniformDeclaration } from "./safelight";

const UNIFORMS: Record<UniformKey, UniformDeclaration> = {
  amount: { key: "amount", glslType: "float", default: DEFAULTS.amount, range: RANGES.amount, label: "Blur amount" },
  near: { key: "near", glslType: "float", default: DEFAULTS.near, range: { min: 0, max: 1 }, label: "Focal range near", display: FOCAL_EDGE_DISPLAY },
  far: { key: "far", glslType: "float", default: DEFAULTS.far, range: { min: 0, max: 1 }, label: "Focal range far", display: FOCAL_EDGE_DISPLAY },
  shape: { key: "shape", glslType: "int", default: DEFAULTS.shape, range: { min: 0, max: SHAPES.length - 1, step: 1 }, label: "Bokeh", display: { options: SHAPES.map((s) => SHAPE_LABELS[s].label) } },
  boost: { key: "boost", glslType: "float", default: DEFAULTS.boost, range: RANGES.boost, label: "Boost" },
  view: { key: "view", glslType: "float", default: 0 },
};

const passUniforms = (...keys: UniformKey[]): UniformDeclaration[] => keys.map((k) => UNIFORMS[k]);

/** A share of the photo's long edge. */
const EDGE_FADE = 0.008;

export function lensBlurStage(): ProcessingStageContribution {
  const [base, levels, gather, smooth] = PASSES;
  return {
    id: STAGE_ID,
    name: "Lens Blur",
    phase: "scene-linear",
    // Ahead of the scene-linear looks (Glow at 70): they see the blurred photo.
    priority: 30,
    reads: "current",
    space: { encoding: "linear", primaries: "rec709" },
    glsl: INLINE_GLSL,
    helpers: INLINE_HELPERS,
    uniforms: [...Object.values(UNIFORMS), { key: FOUND_KEY, glslType: "float", default: 0, computed: true }],
    textures: [{ key: DEPTH_KEY, kind: "dynamic", perPhoto: true }],
    passes: [
      { channels: 4, glsl: base.glsl, helpers: base.helpers, iterations: { key: "amount", max: 1 }, uniforms: passUniforms("boost") },
      { channels: 4, glsl: levels.glsl, helpers: levels.helpers, iterations: { key: "amount", max: MAX_LEVELS - 1 }, keep: true },
      {
        channels: 4,
        glsl: gather.glsl,
        helpers: gather.helpers,
        iterations: { key: "amount", max: 1 },
        uniforms: passUniforms("amount", "near", "far", "shape", "boost"),
      },
      { channels: 4, glsl: smooth.glsl, helpers: smooth.helpers, iterations: { key: "amount", max: 1 } },
    ],
    dormantWhen: { amount: 0, view: 0 },
    // Past the photo's edge, where another extension fills the frame, the blur
    // beside the edge goes on for a little before the copy's own takes over.
    edgeResult: { as: "colour", fade: EDGE_FADE },
    presetScope: "per-image",
  };
}
