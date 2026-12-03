import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { DEPTH_KIND } from "../src/depth-range";
import { activate, deactivate } from "../src/index";
import { PARAM } from "../src/params";
import { ui } from "../src/store";
import type { MaskComponentKindContribution, MaskCoverageBitmap } from "../src/safelight";
import { fakeApi, PHOTO_ID, type Rig } from "./support/fake-api";

const WITH_DEPTH = { [PARAM.method]: "simple" };
const NEAR_HALF = { far: 0.5, near: 1, farFalloff: 0, nearFalloff: 0 };

function start(initial: Record<string, unknown> = {}): { rig: Rig; kind: MaskComponentKindContribution } {
  const rig = fakeApi(initial);
  activate(rig.api);
  const kind = rig.maskKinds.get(DEPTH_KIND);
  if (!kind) throw new Error("no Depth Range kind");
  return { rig, kind };
}

const cover = (kind: MaskComponentKindContribution, values: Record<string, unknown>, photoId = PHOTO_ID) =>
  kind.coverage({ photoId, componentId: "c1", values, signal: new AbortController().signal });

const row = (c: MaskCoverageBitmap, y: number) => [...c.data.subarray(y * c.width, (y + 1) * c.width)];

afterEach(() => {
  cleanup();
  deactivate();
});

describe("the Depth Range mask component", () => {
  it("is registered with Masking's kinds, and taken away when Lens Blur stops", () => {
    const { rig, kind } = start();
    expect(kind.label).toBe("Depth Range");
    expect(kind.create()).toEqual({ far: 0, near: 1, farFalloff: 0.1, nearFalloff: 0.1 });
    act(() => deactivate());
    expect(rig.maskKinds.has(DEPTH_KIND)).toBe(false);
  });

  it("covers nothing on a photo without a depth", async () => {
    const { kind } = start();
    expect(await cover(kind, NEAR_HALF)).toBeNull();
  });

  it("covers the photo's depth inside the range: the near bottom of the simple depth, not its far top", async () => {
    const { kind } = start(WITH_DEPTH);
    const c = (await cover(kind, NEAR_HALF))!;
    expect(c.width).toBe(64);
    expect(c.height).toBe(48);
    expect(row(c, 0).every((b) => b === 0)).toBe(true);
    expect(row(c, c.height - 1).every((b) => b === 255)).toBe(true);
  });

  it("asks Masking to draw it again when the photo's depth changes", async () => {
    const { rig } = start();
    expect(rig.refreshed).toEqual([]);
    act(() => rig.setParams(WITH_DEPTH));
    await waitFor(() => expect(rig.refreshed).toContain(DEPTH_KIND));
  });

  it("sets its range around the depth clicked on the photo, once the depth is there", async () => {
    const { rig, kind } = start();
    expect(kind.onPoint!(kind.create(), { u: 0.5, v: 0.9, alt: false, shift: false })).toBeNull();
    act(() => rig.setParams(WITH_DEPTH));
    await waitFor(() => expect(rig.refreshed).toContain(DEPTH_KIND));
    const next = kind.onPoint!(kind.create(), { u: 0.5, v: 0.9, alt: false, shift: false })!;
    expect((Number(next.near) + Number(next.far)) / 2).toBeCloseTo(0.9, 1);
    expect(kind.markers!(next)).toEqual([{ u: 0.5, v: 0.9 }]);
  });
});

describe("the Depth Range controls", () => {
  function showControls(kind: MaskComponentKindContribution, values: Record<string, unknown>) {
    const Controls = kind.Controls!;
    return render(React.createElement(Controls, { values, setValues: () => undefined, commit: () => undefined }));
  }

  it("offer to estimate the depth when the photo has none, and no sliders yet", () => {
    const { rig, kind } = start();
    const { container } = showControls(kind, kind.create());
    expect(screen.getByText("Estimate depth")).toBeTruthy();
    expect(rig.sliders(container)).toEqual([]);
  });

  it("have the luminance range's four sliders, in depth's words, once it has one", () => {
    const { rig, kind } = start(WITH_DEPTH);
    const { container } = showControls(kind, { far: 0.2, near: 0.6, farFalloff: 0.1, nearFalloff: 0.3 });
    expect(screen.queryByText("Estimate depth")).toBeNull();
    expect(rig.sliders(container).map((s) => [s.label, s.value])).toEqual([
      ["Far", 20],
      ["Near", 60],
      ["Far Falloff", 10],
      ["Near Falloff", 30],
    ]);
  });

  it("set the estimate's error in the kit's small secondary text", () => {
    const { kind } = start();
    showControls(kind, kind.create());
    act(() => ui().setState({ error: "The depth model could not be read." }));
    const el = screen.getByText("The depth model could not be read.");
    expect(el.getAttribute("data-text-tone")).toBe("secondary");
    expect(el.getAttribute("data-text-size")).toBe("sm");
  });

  it("give each range slider its own tooltip", () => {
    const { rig, kind } = start(WITH_DEPTH);
    const { container } = showControls(kind, kind.create());
    const sliders = rig.sliders(container);
    expect(sliders).toHaveLength(4);
    for (const s of sliders) expect(s.title).toBeTruthy();
    for (const el of container.querySelectorAll("[data-slider]")) expect(el.parentElement?.getAttribute("title")).toBeNull();
  });
});
