// Lens Blur, a Safelight extension (GPL-3.0-or-later).
// The focal range over the photo's depths: how much of the photo lies at each
// depth, nearest on the left, as a graph under core's marker strip. Its two
// markers are the range's near and far ends; drag either, or the range itself,
// to move it, and a click outside it centres it there.

import type { Band } from "./model";
import { React, api } from "./rt";

const BINS = 64;
const HEIGHT = 40;
const GAP = 0.005;
const STEP = 0.0001;
const KEY_STEP = 0.01;
const HANDLE_LABELS = ["Near edge", "Far edge"];

const round4 = (v: number) => Math.round(v * 1e4) / 1e4;
const percent = (v: number) => `${Math.round(100 * v)}%`;

/** How much of the photo lies at each depth, as bars the markers stand on. */
export function DepthHistogram({ histogram }: { histogram: number[] | null }) {
  const { tokens } = api.ui;
  const peak = Math.max(1e-6, ...(histogram ?? [0]));
  const bins = histogram?.length ?? BINS;
  return (
    <div style={{ position: "relative", height: HEIGHT }}>
      {histogram?.map((v, i) => (
        <div
          key={i}
          data-depth-bin=""
          style={{
            position: "absolute",
            bottom: 0,
            left: `${(100 * i) / bins}%`,
            width: `${100 / bins}%`,
            height: `${(100 * v) / peak}%`,
            background: tokens.textMuted,
            opacity: 0.55,
          }}
        />
      ))}
    </div>
  );
}

export function DepthStrip(props: { histogram: number[] | null; band: Band; onChange: (b: Band) => void; onCommit: () => void }) {
  const { MarkerStrip } = api.components;
  const { histogram, band, onChange, onCommit } = props;
  const t = api.i18n.useT();
  return (
    <MarkerStrip
      label={t("Focal range")}
      handleLabels={HANDLE_LABELS.map((l) => t(l))}
      values={[round4(1 - band.near), round4(1 - band.far)]}
      min={0}
      max={1}
      step={STEP}
      keyStep={KEY_STEP}
      minGap={GAP}
      span={[0, 1]}
      spanJumps
      formatValue={percent}
      title={t("The photo's depths, nearest on the left. The lit range stays sharp: drag its edges to widen or narrow it, drag it to move it, or click elsewhere to focus there. The arrow keys move it too.")}
      backdrop={<DepthHistogram histogram={histogram} />}
      onChange={([left, right]) => onChange({ near: round4(1 - left), far: round4(1 - right) })}
      onCommit={onCommit}
    />
  );
}

export const HISTOGRAM_BINS = BINS;
