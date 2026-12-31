import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { DepthHistogram } from "../src/DepthStrip";
import { activate, deactivate, PANEL_ID } from "../src/index";
import { PARAM, SHAPES, STAGE_ID } from "../src/params";
import { BRUSH_START_OPACITY, ui } from "../src/store";
import { fakeApi, OTHER_ID, PHOTO_ID, type Rig } from "./support/fake-api";

function start(initial: Record<string, unknown> = {}): Rig {
  const rig = fakeApi(initial);
  activate(rig.api);
  return rig;
}

function show(rig: Rig) {
  const panel = rig.panels.find((p) => p.id === PANEL_ID);
  if (!panel) throw new Error("no panel");
  return render(React.createElement(panel.component));
}

const WITH_DEPTH = { [PARAM.method]: "simple", [PARAM.amount]: 50, [PARAM.near]: 0.6, [PARAM.far]: 0.5 };

afterEach(() => {
  cleanup();
  deactivate();
});

describe("activation", () => {
  it("registers the stage, the depth provider and the panel", () => {
    const rig = start();
    expect(rig.stages.map((s) => s.id)).toEqual([STAGE_ID]);
    expect(rig.providers.has(`${STAGE_ID}.depth`)).toBe(true);
    expect(rig.panels.map((p) => p.title)).toEqual(["Lens Blur"]);
  });

  it("lets go of the canvas and the depth view when it stops", async () => {
    const rig = start(WITH_DEPTH);
    show(rig);
    fireEvent.click(screen.getByText("Pick"));
    fireEvent.click(screen.getByRole("checkbox"));
    expect(rig.tool()).not.toBeNull();
    expect(rig.viewValues()).toEqual({ [PARAM.view]: 1 });
    act(() => deactivate());
    expect(rig.tool()).toBeNull();
    expect(rig.viewValues()).toBeNull();
  });
});

describe("other photos' edits", () => {
  it("lets go of what core holds for a photo whose edit changed elsewhere (a paste), so it is asked for again", () => {
    const rig = start();
    act(() => rig.broadcast({ type: "edit-update", payload: { photoId: "7d1f0000-1111-4222-8333-944455556666" } }));
    expect(rig.dropped).toEqual([`${STAGE_ID}.depth#7d1f0000-1111-4222-8333-944455556666`]);
  });

  it("leaves the open photo's own depth, which it sets itself", () => {
    const rig = start();
    act(() => rig.broadcast({ type: "edit-update", payload: { photoId: PHOTO_ID } }));
    act(() => rig.broadcast({ type: "edit-update", payload: { photoId: null } }));
    expect(rig.dropped).toEqual([]);
  });
});

describe("a photo whose file was saved again", () => {
  const change = (rig: Rig, id: string, over: object) =>
    act(() => rig.catalog.setState((s) => ({ photos: s.photos.map((p) => (p.id === id ? { ...p, ...over } : p)) })));

  it("lets go of what core holds for it, not for one read again unchanged", () => {
    const rig = start();
    change(rig, OTHER_ID, { rating: 3 });
    change(rig, OTHER_ID, { fileRevision: "c7028d94d949fde5" });
    expect(rig.dropped).toEqual([]);
    change(rig, OTHER_ID, { fileRevision: "05bc46639c409371.mybb2exm" });
    expect(rig.dropped).toEqual([`${STAGE_ID}.depth#${OTHER_ID}`]);
  });

  it("takes the open one's depth down until its new pixels arrive", async () => {
    const rig = start(WITH_DEPTH);
    await waitFor(() => expect(rig.textures.size).toBe(1));
    change(rig, PHOTO_ID, { fileRevision: "05bc46639c409371.mybb2exm" });
    await waitFor(() => expect(rig.textures.size).toBe(0));
    act(() => rig.arrive());
    await waitFor(() => expect(rig.textures.size).toBe(1));
  });

  it("has no frame wait for the open one's pixels once Develop is left", async () => {
    const rig = start({ ...WITH_DEPTH, [PARAM.method]: "model" });
    change(rig, PHOTO_ID, { fileRevision: "05bc46639c409371.mybb2exm" });
    const asked = rig.providers.get(`${STAGE_ID}.depth`)!(PHOTO_ID, new AbortController().signal);
    act(() => rig.ui.setState({ activeModule: "library" }));
    await expect(asked).rejects.toThrow(/no depth for this photo yet/);
  });

  it("changes nothing on a Safelight that can't tell", () => {
    const rig = fakeApi({}, { safelight: "3.2.11" });
    activate(rig.api);
    change(rig, OTHER_ID, { fileRevision: "05bc46639c409371.mybb2exm" });
    expect(rig.dropped).toEqual([]);
  });
});

describe("before the photo has a depth", () => {
  it("offers the estimate and the simple depth, each explained on hover", () => {
    show(start());
    expect(screen.getByText("Estimate depth").getAttribute("title")).toMatch(/downloads the depth model.*27 MB/);
    expect(screen.getByText("Simple depth").getAttribute("title")).toMatch(/far at the top/);
  });

  it("makes the simple depth and starts a blur focused on the middle, as one step", async () => {
    const rig = start();
    show(rig);
    fireEvent.click(screen.getByText("Simple depth"));
    await waitFor(() => expect(rig.commits).toEqual(["Lens Blur depth"]));
    expect(rig.params()[PARAM.method]).toBe("simple");
    expect(rig.params()[PARAM.amount]).toBe(50);
    await waitFor(() => expect([...rig.textures.keys()]).toEqual([`${STAGE_ID}.depth#${PHOTO_ID}`]));
    await screen.findByText("Blur amount 50");
  });

  it("clears an earlier notice once the photo's depth is made", async () => {
    const rig = start();
    show(rig);
    act(() => ui().setState({ error: "Lens Blur has no depth for this photo yet: open it in Develop to estimate it." }));
    expect(screen.getByText(/no depth for this photo yet/)).toBeTruthy();
    act(() => rig.setParams({ [PARAM.method]: "simple" }));
    await waitFor(() => expect(screen.queryByText(/no depth for this photo yet/)).toBeNull());
  });
});

describe("the panel's notes", () => {
  it("set the busy and error text in the kit's small secondary text", () => {
    const rig = start();
    show(rig);
    act(() => ui().setState({ busy: "estimate", error: "The depth model could not be read." }));
    for (const text of ["Estimating depth", "The depth model could not be read."]) {
      const el = screen.getByText(text);
      expect(el.getAttribute("data-text-tone")).toBe("secondary");
      expect(el.getAttribute("data-text-size")).toBe("sm");
    }
  });
});

describe("with a depth", () => {
  it("shows the blur's controls, each with a tooltip", () => {
    const rig = start(WITH_DEPTH);
    const { container } = show(rig);
    expect(rig.sliders(container).map((s) => s.label)).toEqual(["Blur amount", "Boost"]);
    for (const s of rig.sliders(container)) expect(s.title).toBeTruthy();
    for (const el of container.querySelectorAll("[data-slider]")) expect(el.parentElement?.getAttribute("title")).toBeNull();
    expect(rig.markerStrip("Focal range").title).toMatch(/nearest on the left/);
  });

  it("puts the depth method's tooltip on its select", () => {
    const rig = start(WITH_DEPTH);
    show(rig);
    expect(screen.getByLabelText("Depth").getAttribute("title")).toMatch(/How the depth was made/);
  });

  it("offers to estimate the depth again beside an estimated depth, explained on hover", async () => {
    const rig = start({ ...WITH_DEPTH, [PARAM.method]: "model" });
    show(rig);
    const again = screen.getByLabelText("Estimate again");
    expect(again.getAttribute("title")).toMatch(/doesn't match the photo/);
    act(() => ui().setState({ busy: "estimate" }));
    expect((screen.getByLabelText("Estimate again") as HTMLButtonElement).disabled).toBe(true);
    act(() => ui().setState({ busy: null }));
    act(() => rig.setParams({ [PARAM.method]: "simple" }));
    expect(screen.queryByLabelText("Estimate again")).toBeNull();
  });

  it("puts the depth view's tooltip on its toggle", () => {
    const rig = start(WITH_DEPTH);
    show(rig);
    const toggle = screen.getByText("Show depth").closest("label");
    expect(toggle?.getAttribute("title")).toBeTruthy();
    expect(toggle?.parentElement?.getAttribute("title")).toBeNull();
  });

  it("writes a drag live and makes its release one step", () => {
    const rig = start(WITH_DEPTH);
    const { container } = show(rig);
    const [amount] = rig.sliders(container);
    act(() => amount.onChange(80));
    expect(rig.params()[PARAM.amount]).toBe(80);
    act(() => amount.onCommit?.());
    expect(rig.commits).toEqual(["Lens Blur: Blur amount"]);
  });

  it("offers the five bokeh shapes", () => {
    const rig = start(WITH_DEPTH);
    show(rig);
    const select = screen.getByLabelText("Bokeh") as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(["Circle", "Bubble", "5 blades", "Ring", "Cat eye"]);
    fireEvent.change(select, { target: { value: String(SHAPES.indexOf("ring")) } });
    expect(rig.params()[PARAM.shape]).toBe(SHAPES.indexOf("ring"));
    expect(rig.commits).toEqual(["Lens Blur: Bokeh"]);
  });

  it("holds the canvas for picking the focus, and lets it go on a second click", () => {
    const rig = start(WITH_DEPTH);
    show(rig);
    fireEvent.click(screen.getByText("Pick"));
    expect(rig.tool()?.zoomable).toBe(true);
    expect(screen.getByText("Pick").getAttribute("data-active")).toBe("true");
    fireEvent.click(screen.getByText("Pick"));
    expect(rig.tool()).toBeNull();
  });

  it("shows the brush's settings while a refine brush is held", () => {
    const rig = start(WITH_DEPTH);
    const { container } = show(rig);
    fireEvent.click(screen.getByText("Nearer"));
    expect(rig.sliders(container).map((s) => s.label)).toEqual(["Blur amount", "Boost", "Size", "Feather", "Opacity"]);
    expect(rig.sliders(container)[4].defaultValue).toBe(Math.round(BRUSH_START_OPACITY * 100));
    expect(screen.queryByText("Clear")).toBeNull();
  });

  it("offers to clear the refinements once there are some", () => {
    const rig = start({ ...WITH_DEPTH, [PARAM.refine]: [{ dir: 1, amount: 1, feather: 0, dabs: [0.5, 0.5, 0.1] }] });
    show(rig);
    expect(screen.getByText("Clear").getAttribute("title")).toMatch(/Remove all painted/);
  });

  it("shows the depth over the photo as a view value, never in the edit", () => {
    const rig = start(WITH_DEPTH);
    show(rig);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(rig.viewValues()).toEqual({ [PARAM.view]: 1 });
    expect(PARAM.view in rig.params()).toBe(false);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(rig.viewValues()).toBeNull();
  });

  it("draws the focal range as core's marker strip on a graph of the photo's depths, nearest on the left", () => {
    const rig = start(WITH_DEPTH);
    show(rig);
    const strip = rig.markerStrip("Focal range");
    expect(strip.values).toEqual([0.4, 0.5]);
    expect([strip.min, strip.max]).toEqual([0, 1]);
    expect(strip.span).toEqual([0, 1]);
    expect(strip.spanJumps).toBe(true);
    expect(strip.minGap).toBe(0.005);
    expect(strip.step).toBe(0.0001);
    expect(strip.keyStep).toBe(0.01);
    expect(strip.handleLabels).toEqual(["Near edge", "Far edge"]);
    expect(strip.formatValue?.(0.4)).toBe("40%");
    expect(strip.backdrop).toBeTruthy();
  });

  it("moves the focal range farther a step at a time, as one step", () => {
    const rig = start(WITH_DEPTH);
    show(rig);
    act(() => rig.markerStrip("Focal range").onChange([0.41, 0.51], "span"));
    act(() => rig.markerStrip("Focal range").onCommit?.());
    expect(rig.params()[PARAM.near]).toBeCloseTo(0.59, 6);
    expect(rig.params()[PARAM.far]).toBeCloseTo(0.49, 6);
    expect(rig.commits).toEqual(["Lens Blur: Focal range"]);
    expect(rig.details).toEqual(["Near 41% · Far 51%"]);
  });

  it("moves one edge of the focal range and leaves the other", () => {
    const rig = start(WITH_DEPTH);
    show(rig);
    act(() => rig.markerStrip("Focal range").onChange([0.3, 0.5], 0));
    expect(rig.params()[PARAM.near]).toBe(0.7);
    expect(rig.params()[PARAM.far]).toBe(0.5);
    act(() => rig.markerStrip("Focal range").onChange([0.3, 0.8123], 1));
    expect(rig.params()[PARAM.far]).toBe(0.1877);
    expect(rig.params()[PARAM.near]).toBe(0.7);
  });

  it("snaps a typed amount and boost to the step and keeps them in range", () => {
    const rig = start(WITH_DEPTH);
    const { container } = show(rig);
    const [amount, boost] = rig.sliders(container);
    act(() => amount.onChange(37.6));
    expect(rig.params()[PARAM.amount]).toBe(38);
    act(() => amount.onChange(500));
    expect(rig.params()[PARAM.amount]).toBe(100);
    act(() => boost.onChange(-50));
    expect(rig.params()[PARAM.boost]).toBe(0);
    act(() => boost.onChange(999));
    expect(rig.params()[PARAM.boost]).toBe(100);
  });

  it("shows an off-step amount and boost from the bag on the step", () => {
    const rig = start({ ...WITH_DEPTH, [PARAM.amount]: 37.6, [PARAM.boost]: 12.4 });
    const { container } = show(rig);
    expect(rig.sliders(container).map((s) => s.value)).toEqual([38, 12]);
  });

  it("insets its body as core's panels do", () => {
    const { container } = show(start(WITH_DEPTH));
    expect((container.firstElementChild as HTMLElement).style.padding).toBe("12px");
  });

  it("insets the first-run body as core's panels do", () => {
    const { container } = show(start());
    expect((container.firstElementChild as HTMLElement).style.padding).toBe("12px");
  });

  it("moves the focal range where the strip centres it and commits on release", () => {
    const rig = start(WITH_DEPTH);
    show(rig);
    act(() => rig.markerStrip("Focal range").onChange([0.85, 0.95], "span"));
    act(() => rig.markerStrip("Focal range").onCommit?.());
    expect(rig.params()[PARAM.far]).toBeCloseTo(0.05, 6);
    expect(rig.params()[PARAM.near]).toBeCloseTo(0.15, 6);
    expect(rig.commits).toEqual(["Lens Blur: Focal range"]);
    expect(rig.details).toEqual(["Near 85% · Far 95%"]);
  });

  it("draws the depth histogram behind the strip, a bar per bin as tall as its share of the peak", () => {
    start(WITH_DEPTH);
    const { container } = render(<DepthHistogram histogram={[1, 2, 4, 0]} />);
    const bars = [...container.querySelectorAll<HTMLElement>("[data-depth-bin]")];
    expect(bars.map((b) => b.style.height)).toEqual(["25%", "50%", "100%", "0%"]);
    expect(bars.map((b) => b.style.left)).toEqual(["0%", "25%", "50%", "75%"]);
  });
});
