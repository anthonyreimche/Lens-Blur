// Lens Blur, a Safelight extension (GPL-3.0-or-later).
// The Depth Range mask component's controls, in Masking's editor: the
// luminance range's four sliders, in depth's words, or the estimate when the
// photo has no depth yet.

import { estimate } from "./actions";
import { DEPTH_RANGE_DEFAULTS, normaliseDepthRange, type DepthRangeValues } from "./depth-range";
import { methodOf } from "./params";
import { React, api } from "./rt";
import type { MaskComponentControlsProps } from "./safelight";
import { busyText, ui } from "./store";

const TIPS = {
  estimate:
    "Estimate how far away each part of the photo is, for this mask. The first time, this downloads the depth model (Depth Anything V2 Small, about 27 MB) and keeps it.",
  far: "The farthest depth the mask takes in. Click the photo to centre the range on what you clicked; Shift-click to widen it.",
  near: "The nearest depth the mask takes in.",
  farFalloff: "How gradually the mask fades out beyond its far edge.",
  nearFalloff: "How gradually the mask fades out in front of its near edge.",
};

const pct = (v: number) => Math.round(v * 100);

export function DepthRangeControls({ values, setValues, commit }: MaskComponentControlsProps) {
  const { Slider } = api.components;
  const { Button, ProgressBar, Stack, Text } = api.ui;
  const method = api.stores.useDevelopStore((s) => methodOf(s.paramBag));
  const state = ui()();
  const t = api.i18n.useT();

  if (!method) {
    const busy = busyText(state.busy);
    return (
      <Stack gap={6}>
        <Button variant="primary" size="sm" title={t(TIPS.estimate)} disabled={!!state.busy} onClick={() => void estimate("model", { startBlur: false })}>
          {t("Estimate depth")}
        </Button>
        {busy && <ProgressBar indeterminate />}
        {state.error && <Text tone="secondary">{state.error}</Text>}
      </Stack>
    );
  }

  const range = normaliseDepthRange(values);
  const set = (patch: Partial<DepthRangeValues>) => setValues(patch);
  const done = () => commit("Depth Range");
  return (
    <Stack gap={2}>
      <Slider label={t("Far")} title={t(TIPS.far)} value={pct(range.far)} min={0} max={100} step={1} defaultValue={pct(DEPTH_RANGE_DEFAULTS.far)} onChange={(v) => set({ far: Math.min(v / 100, range.near) })} onCommit={done} />
      <Slider label={t("Near")} title={t(TIPS.near)} value={pct(range.near)} min={0} max={100} step={1} defaultValue={pct(DEPTH_RANGE_DEFAULTS.near)} onChange={(v) => set({ near: Math.max(v / 100, range.far) })} onCommit={done} />
      <Slider label={t("Far Falloff")} title={t(TIPS.farFalloff)} value={pct(range.farFalloff)} min={0} max={100} step={1} defaultValue={pct(DEPTH_RANGE_DEFAULTS.farFalloff)} onChange={(v) => set({ farFalloff: v / 100 })} onCommit={done} />
      <Slider label={t("Near Falloff")} title={t(TIPS.nearFalloff)} value={pct(range.nearFalloff)} min={0} max={100} step={1} defaultValue={pct(DEPTH_RANGE_DEFAULTS.nearFalloff)} onChange={(v) => set({ nearFalloff: v / 100 })} onCommit={done} />
    </Stack>
  );
}
