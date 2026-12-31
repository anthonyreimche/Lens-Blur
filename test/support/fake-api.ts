// A stand-in Safelight API for unit tests, over real React and zustand. It has
// only what this extension uses: reading any other member throws, naming it,
// so a test shows what to add here when the extension starts using more.
//
// The open photo's edit is a param bag in a zustand develop store; the scope a
// panel edits reads and writes it, falling back to the registered uniforms'
// defaults as Safelight's does. The UI kit's controls are plain elements that
// keep the props that matter to a test (title, active, disabled).

import * as React from "react";
import { create, type StoreApi } from "zustand";
import type {
  BroadcastMessage,
  CanvasTool,
  MaskComponentKindContribution,
  PanelContribution,
  ParamScope,
  ProcessingStageContribution,
  MarkerStripProps,
  SafelightAPI,
  SliderProps,
  StageTextureData,
} from "../../src/safelight";

type Provide = (variant: string, signal: AbortSignal) => Promise<StageTextureData | null>;

export const PHOTO_ID = "0b9c4e1e-1111-4222-8333-944455556666";
export const OTHER_ID = "7d1f0000-1111-4222-8333-944455556666";

interface FakePhoto {
  id: string;
  relPath: string;
  fileSize: number;
  rotation: number;
  /** From Safelight 3.3.1. */
  fileRevision?: string;
}

/** The official brush's defaults as the fake hands them out. */
export const BRUSH_DEFAULTS = Object.freeze({ size: 0.08, feather: 0.5, opacity: 1, flow: 1 });

type BrushSetting = keyof typeof BRUSH_DEFAULTS;

// A stand-in for core's step table: one step up per setting, enough to show
// the extension hands its settings to core and applies what comes back.
const BRUSH_STEPS: Record<string, { key: BrushSetting; by: number }> = {
  "brush.larger": { key: "size", by: 0.01 },
  "brush.featherUp": { key: "feather", by: 0.05 },
  "brush.opacityUp": { key: "opacity", by: 0.1 },
  "brush.flowUp": { key: "flow", by: 0.1 },
};

function stepBrush(action: string, brush: Partial<Record<BrushSetting, number>>) {
  const s = BRUSH_STEPS[action];
  const now = s ? brush[s.key] : undefined;
  return s && now !== undefined ? { key: s.key, value: now + s.by } : null;
}

export interface BrushCursorSeen {
  at: { x: number; y: number } | "centre" | null;
  size: number;
  feather: number;
  erase?: boolean;
}

export interface Rig {
  api: SafelightAPI;
  panels: PanelContribution[];
  stages: ProcessingStageContribution[];
  providers: Map<string, Provide>;
  /** The photo's param bag, by qualified key, without defaults. */
  params(): Readonly<Record<string, unknown>>;
  setParams(patch: Record<string, unknown>): void;
  commits: string[];
  /** The detail each undo step was committed with, in step order. */
  details: (string | undefined)[];
  /** Stage texture variants set, by "{stageId}.{key}#{variant}". */
  textures: Map<string, StageTextureData>;
  /** Provided variants let go of, as "{stageId}.{key}#{variant}". */
  dropped: string[];
  catalog: Pick<StoreApi<{ photos: FakePhoto[] }>, "setState">;
  /** The module on screen. */
  ui: Pick<StoreApi<{ activeModule: string }>, "setState">;
  /** The open photo's source arrives. */
  arrive(): void;
  /** Sends a message as another part of the app broadcasts it. */
  broadcast(message: BroadcastMessage): void;
  /** Mask component kinds registered, by name. */
  maskKinds: Map<string, MaskComponentKindContribution>;
  /** Kinds whose coverage was refreshed, by name, in order. */
  refreshed: string[];
  /** The canvas tool held now, if any. */
  tool(): CanvasTool | null;
  viewValues(): Record<string, unknown> | null;
  sliders(root: ParentNode): SliderProps[];
  /** The props the range slider named `label` last rendered with. */
  markerStrip(label: string): MarkerStripProps;
  /** What the official brush ring was last drawn with, if it was. */
  brushCursor(): BrushCursorSeen | null;
  /** Every key the extension asked api.i18n for, in any language. */
  asked: Set<string>;
}

/** Fills `{name}` placeholders the way core does; plural forms aren't needed here. */
const fill = (text: string, values?: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));

type Props = Record<string, unknown> & { children?: React.ReactNode };

export function fakeApi(initial: Record<string, unknown> = {}, { language = "en", messages = {} as Record<string, string>, safelight = "3.3.1" as "3.2.11" | "3.3.1" } = {}): Rig {
  const asked = new Set<string>();
  const t = (key: string, values?: Readonly<Record<string, string | number>>): string => {
    asked.add(key);
    return fill(messages[key] ?? key, values);
  };
  const panels: PanelContribution[] = [];
  const stages: ProcessingStageContribution[] = [];
  const providers = new Map<string, Provide>();
  const commits: string[] = [];
  const details: (string | undefined)[] = [];
  const textures = new Map<string, StageTextureData>();
  const dropped: string[] = [];
  const listeners = new Set<(m: BroadcastMessage) => void>();
  const maskKinds = new Map<string, MaskComponentKindContribution>();
  const refreshed: string[] = [];
  const defaults = new Map<string, unknown>();
  const develop = create<{
    photoId: string | null;
    paramBag: Record<string, unknown>;
    setDynParams(patch: Record<string, unknown>): void;
    commitEdit(label: string, options?: { detail?: string }): Promise<void>;
  }>()((set) => ({
    photoId: PHOTO_ID,
    paramBag: { ...initial },
    setDynParams: (patch) =>
      set((s) => {
        const next = { ...s.paramBag, ...patch };
        for (const [k, v] of Object.entries(patch)) if (v === undefined) delete next[k];
        return { paramBag: next };
      }),
    commitEdit: async (label, options) => void (commits.push(label), details.push(options?.detail)),
  }));
  const catalog = create<{ photos: FakePhoto[] }>()(() => ({
    photos: [
      { id: PHOTO_ID, relPath: "a/IMG_1.CR2", fileSize: 1000, rotation: 0 },
      { id: OTHER_ID, relPath: "a/IMG_2.CR2", fileSize: 1000, rotation: 0 },
    ],
  }));
  const ui = create<{ activeModule: string }>()(() => ({ activeModule: "develop" }));
  const pixels = () => ({ data: new Uint8ClampedArray(64 * 48 * 4).fill(100), width: 64, height: 48 });
  let source = pixels();
  const arrivals = new Set<() => void>();
  const canvas = create<{ held: CanvasTool | null; view: Record<string, unknown> | null }>()(() => ({ held: null, view: null }));
  const sliderProps = new Map<number, SliderProps>();
  const markerStripProps = new Map<string, MarkerStripProps>();
  let cursorSeen: BrushCursorSeen | null = null;

  function BrushCursor(props: BrushCursorSeen) {
    cursorSeen = props.at === null ? null : { ...props };
    return null;
  }

  // A 400 × 300 photo shown at 1:1 from the overlay's top left.
  const overlay = {
    rect: { x: 0, y: 0, w: 400, h: 300 },
    imageRect: { x: 0, y: 0, w: 400, h: 300 },
    nonce: 1,
    toScreen: (u: number, v: number) => ({ x: u * 400, y: v * 300 }),
    toImage: (x: number, y: number) => ({ x: x / 400, y: y / 300 }),
    radiusToScreen: (r: number) => r * 300,
    radiusToImage: (px: number) => px / 300,
    region: { x: 0, y: 0, width: 1, height: 1 },
    imageAspect: 4 / 3,
    zoomScale: 1,
  };
  let nextSlider = 0;

  function useParamScope(): ParamScope {
    const params = develop((s) => s.paramBag);
    return {
      maskId: null,
      getParam: (key) => (key in params ? params[key] : defaults.get(key)),
      getParams: () => params,
      setParams: (patch) => develop.getState().setDynParams(patch),
      commit: (label, options) => void (commits.push(label), details.push(options?.detail)),
    };
  }

  function MarkerStrip(props: MarkerStripProps) {
    markerStripProps.set(props.label, props);
    return React.createElement("div", { role: "group", "aria-label": props.label, title: props.title }, props.backdrop);
  }

  function Slider(props: SliderProps) {
    const id = React.useRef(nextSlider++).current;
    sliderProps.set(id, props);
    return React.createElement("div", { "data-slider": id, title: props.title }, `${props.label} ${props.value}`);
  }

  const passThrough = (tag: string) =>
    function Element({ children, active, variant: _variant, size: _size, full: _full, ...rest }: Props) {
      return React.createElement(tag, { ...rest, "data-active": active ? "true" : undefined }, children);
    };

  const members = {
    version: 1,
    extensionId: "lens-blur",
    react: React,
    i18n: {
      t,
      useT: () => t,
      language: () => language,
      useLanguage: () => language,
      onChange: () => () => {},
    },
    assetUrl: (path: string) => `app://bundle/__plugins__/lens-blur/${path}?v=1.0.1`,
    registerPanel: (c: PanelContribution) => void panels.push(c),
    registerProcessingStage: (c: ProcessingStageContribution) => {
      stages.push(c);
      for (const u of c.uniforms) defaults.set(`${c.id}.${u.key}`, u.default);
    },
    setStageTextureProvider: (stageId: string, key: string, provide: Provide | null) => {
      if (provide) providers.set(`${stageId}.${key}`, provide);
      else providers.delete(`${stageId}.${key}`);
    },
    setStageTexture: (stageId: string, key: string, tex: StageTextureData | null, variant?: string) => {
      const at = `${stageId}.${key}#${variant ?? ""}`;
      if (tex) textures.set(at, tex);
      else textures.delete(at);
    },
    dropStageTextureVariants: (stageId: string, key: string, variant?: string) => void dropped.push(`${stageId}.${key}#${variant ?? ""}`),
    events: {
      onBroadcast: (handler: (m: BroadcastMessage) => void) => {
        listeners.add(handler);
        return () => listeners.delete(handler);
      },
    },
    network: { fetch: async () => new Response(new Uint8Array([0])) },
    components: { Slider, MarkerStrip },
    ui: {
      Button: passThrough("button"),
      Field: ({ label, children }: Props) => React.createElement("label", null, label as React.ReactNode, children),
      ProgressBar: () => React.createElement("progress"),
      Row: ({ children }: Props) => React.createElement("div", null, children),
      Stack: ({ children, style }: Props & { style?: React.CSSProperties }) => React.createElement("div", { style }, children),
      Section: ({ title, right, children }: Props) =>
        React.createElement("section", null, React.createElement("h3", null, title as React.ReactNode), right as React.ReactNode, children),
      Select: ({ value, onChange, options, ariaLabel, title, disabled }: Props & { onChange: (v: string) => void; options: { value: string; label: string }[] }) =>
        React.createElement(
          "select",
          { value, "aria-label": ariaLabel, title, disabled, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value) },
          options.map((o) => React.createElement("option", { key: o.value, value: o.value }, o.label)),
        ),
      Toggle: ({ checked, onChange, label, title }: Props & { checked: boolean; onChange: (v: boolean) => void }) =>
        React.createElement("label", { title }, label as React.ReactNode, React.createElement("input", { type: "checkbox", checked, onChange: () => onChange(!checked) })),
      Text: ({ children, tone, size }: Props & { tone?: string; size?: string }) =>
        React.createElement("span", { "data-text-tone": tone ?? "primary", "data-text-size": size ?? "sm" }, children),
      tokens: {
        surface1: "var(--color-surface-1)",
        borderSubtle: "var(--color-border-subtle)",
        textSecondary: "var(--color-text-secondary)",
        textMuted: "var(--color-text-muted)",
        accent: "var(--color-accent)",
      },
    },
    develop: {
      useParamScope,
      useCanvasToolHeld: () => canvas((s) => s.held !== null),
      setCanvasTool: (t: CanvasTool | null) => canvas.setState({ held: t }),
      setViewValues: (v: Record<string, unknown> | null) => canvas.setState({ view: v }),
      sourcePixels: () => source,
      renderPhotoFrame: async () => null,
      setCanvasCursor: () => () => undefined,
      onSourcePixels: (listener: () => void) => {
        arrivals.add(listener);
        return () => arrivals.delete(listener);
      },
      getPhotoData: async () => null,
      putPhotoData: () => undefined,
      useDevelopOverlay: () => overlay,
      registerMaskComponentKind: (kind: MaskComponentKindContribution) => void maskKinds.set(kind.name, kind),
      unregisterMaskComponentKind: (name: string) => void maskKinds.delete(name),
      refreshMaskCoverage: (name: string) => void refreshed.push(name),
      brush: { defaults: BRUSH_DEFAULTS, actions: Object.keys(BRUSH_STEPS), step: stepBrush },
      BrushCursor,
      framePoint: (el: Element, clientX: number, clientY: number) => {
        const r = el.getBoundingClientRect();
        const zoom = r.width > 0 && el instanceof HTMLElement && el.offsetWidth > 0 ? r.width / el.offsetWidth : 1;
        return { x: (clientX - r.left) / zoom, y: (clientY - r.top) / zoom };
      },
    },
    stores: { useDevelopStore: develop, useCatalogStore: catalog, useUIStore: ui, create },
    catalog: {
      getEditState: async () => null,
      // As core's, from 3.3.1.
      contentsRevision: safelight === "3.2.11" ? undefined : ({ fileRevision }: FakePhoto) => (fileRevision?.includes(".") ? fileRevision : undefined),
    },
  };

  return {
    // The fake carries only what the extension reads; the strict proxy names
    // anything else it reaches for.
    api: strict(members, "api") as unknown as SafelightAPI,
    panels,
    stages,
    providers,
    params: () => develop.getState().paramBag,
    setParams: (patch) => develop.getState().setDynParams(patch),
    commits,
    details,
    textures,
    dropped,
    catalog,
    ui,
    arrive: () => {
      source = pixels();
      for (const listener of arrivals) listener();
    },
    maskKinds,
    refreshed,
    broadcast: (m) => {
      for (const l of [...listeners]) l(m);
    },
    tool: () => canvas.getState().held,
    viewValues: () => canvas.getState().view,
    brushCursor: () => cursorSeen,
    asked,
    markerStrip: (label) => {
      const props = markerStripProps.get(label);
      if (!props) throw new Error(`no marker strip "${label}"`);
      return props;
    },
    sliders: (root) =>
      [...root.querySelectorAll("[data-slider]")].map((e) => {
        const props = sliderProps.get(Number(e.getAttribute("data-slider")));
        if (!props) throw new Error("a slider without props");
        return props;
      }),
  };
}

/** Wraps a plain object so reading a member it lacks throws, naming the member. */
function strict<T extends object>(target: T, path: string): T {
  return new Proxy(target, {
    get(obj, key, receiver) {
      if (typeof key === "symbol" || key === "then" || key === "toJSON") return Reflect.get(obj, key, receiver);
      if (!(key in obj)) throw new Error(`The fake API has no ${path}.${key}. Add it to test/support/fake-api.ts.`);
      const value: unknown = Reflect.get(obj, key, receiver);
      const isPlainObject = typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
      return isPlainObject && key !== "react" && key !== "tokens" ? strict(value, `${path}.${key}`) : value;
    },
  });
}
