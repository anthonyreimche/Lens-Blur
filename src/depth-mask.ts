// Lens Blur, a Safelight extension (GPL-3.0-or-later).
// The Depth Range mask component Lens Blur adds to Masking: its coverage is
// drawn from each photo's own depth, the one its blur draws with.

import type { LensBlurController } from "./controller";
import { DepthRangeControls } from "./DepthRangeControls";
import { DEPTH_KIND, DEPTH_RANGE_DEFAULTS, depthRangeCoverage, normaliseDepthRange, pickDepthRange } from "./depth-range";
import type { MaskComponentKindContribution } from "./safelight";

export function depthRangeKind(controller: LensBlurController): MaskComponentKindContribution {
  return {
    name: DEPTH_KIND,
    label: "Depth Range",
    icon: "◒",
    commitLabel: "Depth Range Pick",
    create: () => ({ ...DEPTH_RANGE_DEFAULTS }),
    onPoint: (values, p) => {
      const map = controller.openMap();
      return map ? pickDepthRange(map, normaliseDepthRange(values), p) : null;
    },
    markers: (values) => {
      const pick = normaliseDepthRange(values).pick;
      return pick ? [pick] : [];
    },
    Controls: DepthRangeControls,
    coverage: async ({ photoId, values, signal }) => {
      if (signal.aborted) return null;
      const map = await controller.depthOf(photoId);
      return map && !signal.aborted ? depthRangeCoverage(map, normaliseDepthRange(values)) : null;
    },
  };
}
