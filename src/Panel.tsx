// Lens Blur, a Safelight extension (GPL-3.0-or-later).
// The Develop panel: the depth estimate, then the blur set up as a lens is:
// how much, the bokeh's shape and brightness, the focal range, and the depth
// refined by hand where the estimate is wrong.

import { estimate, estimateAgain, runningController, setShowDepth, setTool } from "./actions";
import type { LensBlurController } from "./controller";
import { DepthStrip, HISTOGRAM_BINS } from "./DepthStrip";
import { DEFAULTS, PARAM, RANGES, SHAPES, SHAPE_LABELS, focalRangeDetail, methodOf, readParams } from "./params";
import { React, api } from "./rt";
import { BRUSH_START_OPACITY, busyText, ui, type Tool } from "./store";
import { readStrokes } from "./depth/strokes";

const TITLE = "Lens Blur";

const SHAPE_OPTIONS = SHAPES.map((s, i) => ({ value: String(i), label: SHAPE_LABELS[s].label }));

const TIPS = {
  estimate:
    "Estimate how far away each part of the photo is. The first time, this downloads the depth model (Depth Anything V2 Small, about 27 MB) and keeps it.",
  simple: "Use a depth that runs from far at the top of the photo to near at the bottom, without the model. Refine it by painting.",
  amount: "How strongly what lies outside the focal range is blurred.",
  shape: "The shape out-of-focus highlights take.",
  boost: "Brightens the brightest highlights before they blur, so they bloom into bright discs.",
  focus: "Click the photo to focus at that depth, or drag over an area to keep all of it sharp.",
  nearer: "Paint over areas the depth estimate placed too far away.",
  further: "Paint over areas the depth estimate placed too near.",
  clear: "Remove all painted depth corrections.",
  showDepth: "Show the depth over the photo: warm is near, blue is far, the focal range is lit.",
  size: "The brush's size.",
  feather: "How softly the brush's edge fades.",
  strength: "How far one stroke moves the depth.",
  again: "Estimate this photo's depth again, for when it doesn't match the photo. Your settings and painted corrections stay.",
  method: "How the depth was made: by the depth model, or the simple top-to-bottom depth.",
};

/** Each bokeh's tooltip, one sentence pair to translate whole. */
const SHAPE_TIPS = SHAPES.map((s) => `${TIPS.shape} ${SHAPE_LABELS[s].title}.`);

/** `v` on the slider's step grid and inside its range. Core's Slider passes a
 *  typed value through as is, and prints the value it is given raw. */
function onStep(v: number, range: { min: number; max: number; step: number }): number {
  const decimals = (String(range.step).split(".")[1] ?? "").length;
  const snapped = Number((Math.round(v / range.step) * range.step).toFixed(decimals));
  return Math.min(range.max, Math.max(range.min, snapped));
}

const endPreview = () => ui().setState({ brushPreview: false });

function useRevision(controller: LensBlurController | null): number {
  const [revision, setRevision] = React.useState(0);
  React.useEffect(() => controller?.onChange(() => setRevision((r) => r + 1)), [controller]);
  return revision;
}

export function LensBlurPanel() {
  const { Slider } = api.components;
  const { Button, Field, ProgressBar, Row, Section, Select, Stack, Text, Toggle } = api.ui;
  const brushDefaults = api.develop.brush.defaults;
  const t = api.i18n.useT();
  const scope = api.develop.useParamScope();
  const bag = scope.getParams();
  const params = readParams(bag);
  const method = methodOf(bag);
  const state = ui()();
  const held = api.develop.useCanvasToolHeld();
  const tool: Tool = held ? state.tool : "none";
  const controller = runningController();
  const revision = useRevision(controller);
  const histogram = React.useMemo(
    () => (method ? (controller?.histogram(HISTOGRAM_BINS) ?? null) : null),
    [controller, method, bag[PARAM.refine], revision],
  );
  if (!controller) return null;
  const strokes = readStrokes(bag[PARAM.refine]);

  const set = (key: keyof typeof PARAM, value: number) => scope.setParams({ [PARAM[key]]: value });
  const toggleTool = (t: Tool) => setTool(tool === t ? "none" : t);
  const busyLabel = busyText(state.busy);

  const status = (
    <>
      {busyLabel && (
        <Stack gap={4}>
          <Text tone="secondary">{t(busyLabel)}</Text>
          <ProgressBar indeterminate />
        </Stack>
      )}
      {state.error && (
        <Row gap={6} align="flex-start">
          <div style={{ flex: 1 }}>
            <Text tone="secondary">{state.error}</Text>
          </div>
          <Button variant="ghost" size="sm" aria-label={t("Dismiss")} onClick={() => ui().setState({ error: null })}>
            ✕
          </Button>
        </Row>
      )}
    </>
  );

  if (!method) {
    return (
      <Stack gap={8} style={{ padding: 12 }}>
        <Row gap={6}>
          <Button variant="primary" size="sm" title={t(TIPS.estimate)} disabled={!!state.busy} onClick={() => void estimate("model")}>
            {t("Estimate depth")}
          </Button>
          <Button variant="secondary" size="sm" title={t(TIPS.simple)} disabled={!!state.busy} onClick={() => void estimate("simple")}>
            {t("Simple depth")}
          </Button>
        </Row>
        {status}
      </Stack>
    );
  }

  return (
    <Stack gap={8} style={{ padding: 12 }}>
      <Stack gap={2}>
        <Slider
          label={t("Blur amount")}
          title={t(TIPS.amount)}
          value={onStep(params.amount, RANGES.amount)}
          min={RANGES.amount.min}
          max={RANGES.amount.max}
          step={RANGES.amount.step}
          defaultValue={DEFAULTS.amount}
          onChange={(v) => set("amount", onStep(v, RANGES.amount))}
          onCommit={() => scope.commit(`${TITLE}: Blur amount`)}
        />
        <Field label={t("Bokeh")}>
          <Select
            ariaLabel={t("Bokeh")}
            title={t(SHAPE_TIPS[params.shape])}
            value={String(params.shape)}
            options={SHAPE_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }))}
            onChange={(v) => {
              set("shape", Number(v));
              scope.commit(`${TITLE}: Bokeh`);
            }}
          />
        </Field>
        <Slider
          label={t("Boost")}
          title={t(TIPS.boost)}
          value={onStep(params.boost, RANGES.boost)}
          min={RANGES.boost.min}
          max={RANGES.boost.max}
          step={RANGES.boost.step}
          defaultValue={DEFAULTS.boost}
          onChange={(v) => set("boost", onStep(v, RANGES.boost))}
          onCommit={() => scope.commit(`${TITLE}: Boost`)}
        />
      </Stack>
      <Section
        title={t("Focal range")}
        right={
          <Button variant="ghost" size="sm" active={tool === "focus"} title={t(TIPS.focus)} onClick={() => toggleTool("focus")}>
            {t("Pick")}
          </Button>
        }
      >
        <DepthStrip
          histogram={histogram}
          band={{ near: params.near, far: params.far }}
          onChange={(b) => scope.setParams({ [PARAM.near]: b.near, [PARAM.far]: b.far })}
          onCommit={() => scope.commit(`${TITLE}: Focal range`, { detail: focalRangeDetail(readParams(scope.getParams())) })}
        />
      </Section>
      <Section
        title={t("Refine depth")}
        right={
          <Row gap={2}>
            {strokes.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                title={t(TIPS.clear)}
                onClick={() => void controller.refine([], `${TITLE}: Clear refinements`)}
              >
                {t("Clear")}
              </Button>
            )}
            {method === "model" && (
              <Button
                variant="ghost"
                size="sm"
                title={t(TIPS.again)}
                aria-label={t("Estimate again")}
                disabled={!!state.busy}
                onClick={() => void estimateAgain()}
              >
                ↻
              </Button>
            )}
          </Row>
        }
      >
        <Stack gap={6}>
          <Row gap={6}>
            <Button variant="secondary" size="sm" active={tool === "nearer"} title={t(TIPS.nearer)} onClick={() => toggleTool("nearer")}>
              {t("Nearer")}
            </Button>
            <Button variant="secondary" size="sm" active={tool === "further"} title={t(TIPS.further)} onClick={() => toggleTool("further")}>
              {t("Further")}
            </Button>
          </Row>
          {(tool === "nearer" || tool === "further") && (
            <Stack gap={2}>
              <Slider
                label={t("Size")}
                title={t(TIPS.size)}
                value={Math.round(state.brushSize * 100)}
                min={1}
                max={50}
                step={1}
                defaultValue={Math.round(brushDefaults.size * 100)}
                onChange={(v) => ui().setState({ brushSize: v / 100, brushPreview: true })}
                onCommit={endPreview}
              />
              <Slider
                label={t("Feather")}
                title={t(TIPS.feather)}
                value={Math.round(state.brushFeather * 100)}
                min={0}
                max={100}
                step={1}
                defaultValue={Math.round(brushDefaults.feather * 100)}
                onChange={(v) => ui().setState({ brushFeather: v / 100, brushPreview: true })}
                onCommit={endPreview}
              />
              <Slider
                label={t("Opacity")}
                title={t(TIPS.strength)}
                value={Math.round(state.brushAmount * 100)}
                min={1}
                max={100}
                step={1}
                defaultValue={Math.round(BRUSH_START_OPACITY * 100)}
                onChange={(v) => ui().setState({ brushAmount: v / 100 })}
              />
            </Stack>
          )}
        </Stack>
      </Section>
      <Row gap={8} justify="space-between">
        <Toggle label={t("Show depth")} title={t(TIPS.showDepth)} checked={state.showDepth} onChange={setShowDepth} />
        <div style={{ minWidth: 110 }}>
          <Select
            title={t(TIPS.method)}
            ariaLabel={t("Depth")}
            value={method}
            disabled={!!state.busy}
            options={[
              { value: "model", label: t("Estimated") },
              { value: "simple", label: t("Simple") },
            ]}
            onChange={(v) => void estimate(v === "simple" ? "simple" : "model")}
          />
        </div>
      </Row>
      {status}
    </Stack>
  );
}
