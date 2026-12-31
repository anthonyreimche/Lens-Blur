// Lens Blur, a Safelight extension (GPL-3.0-or-later).
//
// A shallow depth of field after the fact: each photo's depth is estimated
// (Depth Anything V2 Small, run in the window on WebAssembly, or a simple
// top-to-bottom depth), refined by hand, and handed to a GPU stage that
// blurs what lies outside the focal range as a lens would. Registers the
// stage (stage.ts), the depth provider (controller.ts), the Develop panel and
// the Depth Range mask component (depth-mask.ts).

import { attach, checkModel, detach, setShowDepth, setTool } from "./actions";
import { LensBlurController, type ControllerHost } from "./controller";
import { depthRangeKind } from "./depth-mask";
import { DEPTH_KIND } from "./depth-range";
import { indexedDbStore } from "./depth/store";
import { LensOverlay } from "./Overlay";
import { LensBlurPanel } from "./Panel";
import { DEPTH_KEY, EXT_ID, PARAM, STAGE_ID } from "./params";
import { problemText } from "./problem";
import { api, initRuntime } from "./rt";
import type { CatalogPhoto, DevelopState, SafelightAPI } from "./safelight";
import { lensBlurStage } from "./stage";
import { resetUi, ui } from "./store";

export const PANEL_ID = `${EXT_ID}.panel`;

let running: LensBlurController | null = null;
let stopWatching: (() => void)[] = [];

/** A bitmap's pixels, as 8-bit RGBA rows from the top. */
function pixelsOf(bitmap: ImageBitmap): { data: Uint8ClampedArray; width: number; height: number } | null {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
}

/** What Safelight 3.3.1 adds; older ones can't tell a file saved again at the
 *  same size. */
interface Contents {
  contentsRevision?(photo: Partial<CatalogPhoto>): string | undefined;
}

function contentsOf(host: SafelightAPI, photo: Partial<CatalogPhoto>): string | undefined {
  const catalog: SafelightAPI["catalog"] & Contents = host.catalog;
  return catalog.contentsRevision?.(photo);
}

/** The photos of `photos` whose file came to hold something else since `before`,
 *  the catalogue as it was just now. */
function savedAgain(host: SafelightAPI, photos: readonly CatalogPhoto[], before: readonly CatalogPhoto[]): CatalogPhoto[] {
  return photos.filter((p, i) => {
    const was = before[i];
    return p !== was && p.id === was?.id && contentsOf(host, p) !== contentsOf(host, was);
  });
}

export function hostFor(host: SafelightAPI): ControllerHost {
  const dev = () => host.stores.useDevelopStore.getState();
  return {
    photo: (id) => host.stores.useCatalogStore.getState().photos.find((p) => p.id === id),
    openPhotoId: () => dev().photoId,
    inDevelop: () => host.stores.useUIStore.getState().activeModule === "develop",
    openBag: () => dev().paramBag,
    setBag: (patch) => dev().setDynParams(patch),
    commit: (label, detail) => dev().commitEdit(label, detail ? { detail } : undefined),
    contentsRevision: (photo) => contentsOf(host, photo),
    sourcePixels: () => host.develop.sourcePixels(),
    renderPixels: async (id) => {
      const bitmap = await host.develop.renderPhotoFrame(id, host.develop.normalizeParams({}));
      return bitmap ? pixelsOf(bitmap) : null;
    },
    savedBag: async (id) => {
      const edit = await host.catalog.getEditState(id);
      return edit ? (edit.stack[edit.currentIndex]?.paramBag ?? {}) : null;
    },
    photoData: (key, id) => host.develop.getPhotoData(key, id),
    putOpenPhotoData: (key, data) => host.develop.putPhotoData(key, data),
    setTexture: (id, data) => host.setStageTexture(STAGE_ID, DEPTH_KEY, data, id),
    network: host.network,
  };
}

function reset(): void {
  const dev = api.stores.useDevelopStore.getState();
  dev.setDynParams(Object.fromEntries(Object.values(PARAM).map((k) => [k, undefined])));
  void dev.commitEdit("Lens Blur reset", { detail: "All settings" });
}

export function activate(host: SafelightAPI): void {
  initRuntime(host);
  running?.dispose();
  running = new LensBlurController(hostFor(host), indexedDbStore());
  attach(running, LensOverlay);
  host.registerProcessingStage(lensBlurStage());
  host.setStageTextureProvider(STAGE_ID, DEPTH_KEY, running.provide);
  host.registerPanel({
    id: PANEL_ID,
    title: "Lens Blur",
    component: LensBlurPanel,
    defaultDock: { module: "develop", direction: "right", width: 280 },
    modules: ["develop"],
    onReset: reset,
  });
  host.develop.registerMaskComponentKind(depthRangeKind(running));
  void checkModel().catch(() => undefined);
  for (const stop of stopWatching) stop();
  const c = running;
  const sync = () => void c.syncOpen();
  // Core holds what it was given for a photo (or that it has none) until let go of.
  const forget = (id: string) => host.dropStageTextureVariants(STAGE_ID, DEPTH_KEY, id);
  const openId = () => host.stores.useDevelopStore.getState().photoId;
  const edited = (s: DevelopState, prev: DevelopState) =>
    s.photoId !== prev.photoId || s.paramBag[PARAM.method] !== prev.paramBag[PARAM.method] || s.paramBag[PARAM.refine] !== prev.paramBag[PARAM.refine];
  stopWatching = [
    host.stores.useDevelopStore.subscribe((s, prev) => {
      if (s.photoId !== prev.photoId) c.sourceChanged();
      if (edited(s, prev)) sync();
    }),
    host.develop.onSourcePixels(sync),
    // A photo whose edit changed outside Develop (Paste Settings, Sync) is
    // asked for again, so a pasted blur without a depth is refused.
    host.events.onBroadcast((m) => {
      const id = m.type === "edit-update" ? m.payload.photoId : null;
      if (id && id !== openId()) forget(id);
    }),
    host.stores.useCatalogStore.subscribe((s, prev) => {
      if (s.photos === prev.photos) return;
      for (const { id } of savedAgain(host, s.photos, prev.photos)) {
        if (id !== openId()) forget(id);
        else {
          c.sourceChanged();
          sync();
        }
      }
    }),
    // A frame waiting for the open photo's pixels waits no longer once Develop is left.
    host.stores.useUIStore.subscribe((s, prev) => s.activeModule !== prev.activeModule && sync()),
    c.onError((_message, error) => ui().setState({ error: problemText(error, host.i18n.t) })),
    // A depth made (or let go of, for another photo) settles what was reported before it.
    c.onChange(() => ui().setState({ error: null })),
    // Depth Range masks draw from the open photo's depth.
    c.onChange(() => host.develop.refreshMaskCoverage(DEPTH_KIND)),
  ];
  sync();
}

/** The host sweeps the stage, its provider and the panel after every deactivate. */
export function deactivate(): void {
  for (const stop of stopWatching) stop();
  stopWatching = [];
  setTool("none");
  setShowDepth(false);
  running?.dispose();
  running = null;
  api?.develop.unregisterMaskComponentKind(DEPTH_KIND);
  detach();
  resetUi();
}
