// Lens Blur, a Safelight extension (GPL-3.0-or-later).
// Each photo's depth, from the estimate to the texture the stage draws with.
//
// The depth texture is per photo: every frame of a photo, in Develop,
// thumbnails, exports and headless renders, draws the variant named by the
// photo's own id. The open photo's is set as it is edited (syncOpen); core
// asks provide() for any other photo's when a frame needs it. Either way a
// photo's depth is made from its own edit (its method and refine strokes) and
// its own source: an edit pasted from another photo names nothing of that
// photo's, and a photo with no depth of its own draws none. A file another
// program saved over is another source, though the photo's id, and often the
// file's size, stay the same.
//
// The model's estimate is kept with the photo (photo-data.ts); a virtual copy
// shares its original's, since they share a source. The simple depth is made
// again whenever it is needed. An estimate from a file saved again is noted in
// the photo's edit (PARAM.found), so core draws the grid preview it refused
// while there was none. One made again on request is kept under a name of its
// own, which the edit holds (PARAM.estimate), so Undo brings back the one before.

import { autoBand, depthHistogram } from "./model";
import { depthTexture, type DepthMap } from "./depth/map";
import { WorkerEstimator, fitTo, simpleDepthFor, type DepthEstimator, type DepthMethod, type Pixels } from "./depth/estimator";
import { MODEL, downloadModel, loadModel } from "./depth/model-file";
import { decodeDepth, depthName, encodeDepth, madeAgainKey } from "./depth/photo-data";
import type { ModelStore } from "./depth/store";
import { applyStrokes, readStrokes, shortHash, type DepthStroke } from "./depth/strokes";
import { PARAM, START_AMOUNT, estimateOf, focalRangeDetail, methodOf, readParams } from "./params";
import { Problem } from "./problem";
import type { CatalogPhoto, NetworkAPI, StageTextureData } from "./safelight";

export type PhotoRecord = Pick<CatalogPhoto, "id" | "copyOf" | "relPath" | "fileSize" | "rotation">;
/** The develop param bag, as ParamScope.getParams gives it: untyped at runtime, read through readParams, methodOf and readStrokes. */
type Bag = Readonly<Record<string, unknown>>;

/** What the controller needs of Safelight (index.tsx wires the real API). */
export interface ControllerHost {
  photo(id: string): PhotoRecord | undefined;
  openPhotoId(): string | null;
  /** Whether Develop is on screen: only then do the open photo's pixels arrive. */
  inDevelop(): boolean;
  openBag(): Bag;
  setBag(patch: Record<string, unknown>): void;
  commit(label: string, detail?: string): Promise<void>;
  /** Names the contents another program saved over the photo's file; undefined
   *  for the file as it was imported, and on Safelight before 3.3.1. */
  contentsRevision(photo: PhotoRecord): string | undefined;
  /** The open photo's source, about 1024 px on its long edge. */
  sourcePixels(): Pixels | null;
  /** A small rendering of a photo that isn't open. */
  renderPixels(photoId: string): Promise<Pixels | null>;
  /** The bag of a photo's saved edit. */
  savedBag(photoId: string): Promise<Bag | null>;
  /** What this extension keeps with a photo, under `key`. */
  photoData(key: string, photoId: string): Promise<Uint8Array | null>;
  /** Keeps `data` with the open photo. */
  putOpenPhotoData(key: string, data: Uint8Array): void;
  /** Sets the depth variant of photo `photoId`, or clears it. */
  setTexture(photoId: string, data: StageTextureData | null): void;
  network: Pick<NetworkAPI, "fetch">;
}

/** What a photo's depth is made from. `contents`: ControllerHost.contentsRevision;
 *  without it, the key is the one depths have always been kept under. */
export function sourceKeyOf(photo: PhotoRecord, contents?: string): string {
  const key = `${photo.copyOf ?? photo.id}|${photo.relPath}|${photo.fileSize}|${photo.rotation ?? 0}`;
  return contents === undefined ? key : `${key}|${contents}`;
}

/** What PARAM.found names a file's `contents` by: 24 bits, which a float holds. */
const foundIn = (contents: string | undefined): number | undefined =>
  contents === undefined ? undefined : parseInt(shortHash(contents), 36) >>> 8;

/** Which depth of a photo's is meant: how it is made, and which estimate. */
interface DepthChoice {
  method: DepthMethod;
  /** The name of an estimate made again; null for the first, and the simple depth. */
  estimate: string | null;
}

const choose = (method: DepthMethod, bag: Bag | null): DepthChoice => ({ method, estimate: method === "model" ? estimateOf(bag) : null });

/** The depth the bag's photo draws with, or null before it has one. */
function choiceOf(bag: Bag | null): DepthChoice | null {
  const method = methodOf(bag);
  return method && choose(method, bag);
}

const depthKey = ({ method, estimate }: DepthChoice, sourceKey: string): string =>
  estimate === null ? `${method}|${sourceKey}` : `${method}|${sourceKey}|${estimate}`;

const signatureOf = (choice: DepthChoice, sourceKey: string, strokes: readonly DepthStroke[]): string =>
  `${depthKey(choice, sourceKey)}|${JSON.stringify(strokes)}`;

const KEPT_IN_MEMORY = 6;

const NO_DEPTH_YET = "Lens Blur has no depth for this photo yet: open it in Develop to estimate it.";

/** The open photo's depth can't be made before its pixels arrive; a sync
 *  then waits for them rather than reporting it. */
class AwaitingPixels extends Error {
  constructor() {
    super("The photo is still loading.");
  }
}

/** What the open photo's depth texture was last set from. */
interface Shown {
  photoId: string;
  sourceKey: string;
  sig: string;
  map: DepthMap;
}

const METHOD_NAMES: Record<DepthMethod, string> = { model: "Estimated", simple: "Simple" };

export class LensBlurController {
  private readonly bases = new Map<string, DepthMap>();
  private readonly making = new Map<string, Promise<DepthMap>>();
  private readonly kept = new Set<string>();
  /** The pixels Safelight still answers with from before the open photo, or its file, changed. */
  private outdated: Pixels | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly errorListeners = new Set<(message: string, error: unknown) => void>();
  private estimator: DepthEstimator | null = null;
  private shown: Shown | null = null;
  private version = 0;
  private syncing: Promise<void> | null = null;
  private syncAgain = false;
  /** Called at the next sync, for the frames waiting for the open photo's pixels. */
  private waiting: (() => void)[] = [];

  constructor(
    private readonly host: ControllerHost,
    private readonly store: ModelStore,
    private readonly makeEstimator: (load: () => Promise<ArrayBuffer>) => DepthEstimator = (loadModel) => new WorkerEstimator({ loadModel }),
  ) {}

  /** Calls `listener` when the open photo's depth changes; returns the unsubscribe. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Calls `listener` with the reason the open photo's depth couldn't be made,
   *  and the error, which a Problem words for translation. */
  onError(listener: (message: string, error: unknown) => void): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }

  private changed(): void {
    for (const l of this.listeners) l();
  }

  /** Another photo opened, or the open one's file was saved again: its pixels
   *  are still to come. */
  sourceChanged(): void {
    this.outdated = this.host.sourcePixels();
  }

  private sourcePixels(): Pixels | null {
    const pixels = this.host.sourcePixels();
    if (pixels === this.outdated) return null;
    this.outdated = null;
    return pixels;
  }

  private sourceKey(photo: PhotoRecord): string {
    return sourceKeyOf(photo, this.host.contentsRevision(photo));
  }

  /** Whether the depth model is downloaded (without reading it). */
  hasModel(): Promise<boolean> {
    return this.store.hasModel(MODEL.sha256).catch(() => false);
  }

  /** Downloads the depth model; the person asked for it. */
  downloadModel(): Promise<void> {
    return downloadModel(this.host.network, this.store);
  }

  private remember(key: string, map: DepthMap): void {
    this.bases.delete(key);
    this.bases.set(key, map);
    while (this.bases.size > KEPT_IN_MEMORY) this.bases.delete(this.bases.keys().next().value as string);
  }

  /** `photo`'s depth as `choice` has it, before strokes: from memory, kept with the
   *  photo (or its original), or made now. The model's is made only for the
   *  open photo, from `pixels`; another photo without one has none. The open
   *  photo's simple depth waits for its pixels unless `rendered` allows a
   *  rendering of it (core's provider, which can't wait). */
  private base(photo: PhotoRecord, choice: DepthChoice, pixels: Pixels | null, rendered = false): Promise<DepthMap> {
    const key = depthKey(choice, this.sourceKey(photo));
    const held = this.bases.get(key);
    if (held) {
      this.remember(key, held);
      return Promise.resolve(held);
    }
    // One begun without pixels gives up where one with them estimates, and only
    // the simple depth is ever made from a rendering.
    const making = `${key}|${pixels !== null}|${rendered && choice.method === "simple"}`;
    const running = this.making.get(making);
    if (running) return running;
    const made = this.make(photo, choice, pixels, rendered);
    this.making.set(making, made);
    made.then(
      (map) => {
        this.making.delete(making);
        this.remember(key, map);
      },
      () => this.making.delete(making),
    );
    return made;
  }

  private async make(photo: PhotoRecord, { method, estimate }: DepthChoice, pixels: Pixels | null, rendered: boolean): Promise<DepthMap> {
    const open = photo.id === this.host.openPhotoId();
    if (method === "simple") {
      if (open && !pixels && !rendered) throw new AwaitingPixels();
      const source = pixels ?? (await this.host.renderPixels(photo.id));
      if (!source) throw new Problem("Lens Blur couldn't read the photo to make its depth.");
      return simpleDepthFor(source);
    }
    const kept = await this.keptEstimate(photo, estimate);
    if (kept) return kept;
    if (!pixels) throw open ? new AwaitingPixels() : new Problem(NO_DEPTH_YET);
    return this.estimateFrom(pixels);
  }

  /** The estimate kept with `photo`, or its original, for the source it has now. */
  private async keptEstimate(photo: PhotoRecord, estimate: string | null): Promise<DepthMap | null> {
    const sourceKey = this.sourceKey(photo);
    for (const id of photo.copyOf ? [photo.id, photo.copyOf] : [photo.id]) {
      const kept = decodeDepth(await this.host.photoData(madeAgainKey(estimate), id).catch(() => null), sourceKey);
      if (!kept) continue;
      if (id === photo.id) this.kept.add(`${photo.id}|${depthKey({ method: "model", estimate }, sourceKey)}`);
      return kept;
    }
    return null;
  }

  private async estimateFrom(pixels: Pixels): Promise<DepthMap> {
    if (!(await this.hasModel())) throw new Problem("Lens Blur's depth model isn't downloaded yet: choose Estimate depth in its panel.");
    this.estimator ??= this.makeEstimator(() => loadModel(this.store));
    return fitTo(await this.estimator.estimate(pixels), pixels);
  }

  /** The texture for photo `photoId`'s variant, for core's provider: made from
   *  that photo's own edit, or null for a photo without Lens Blur's depth. */
  readonly provide = async (photoId: string, signal: AbortSignal): Promise<StageTextureData | null> => {
    const photo = this.host.photo(photoId);
    if (!photo) return null;
    const open = photoId === this.host.openPhotoId();
    const bag = open ? this.host.openBag() : await this.host.savedBag(photoId);
    const choice = choiceOf(bag);
    // Paste and sync carry the blur's values but not the method: a blur with
    // no depth of this photo's own is refused, never drawn unblurred.
    if (!choice) {
      if (readParams(bag ?? {}).amount >= 0.5) throw new Problem(NO_DEPTH_YET);
      return null;
    }
    const base = await (open ? this.openBase(photo, choice, signal) : this.base(photo, choice, null, true));
    if (signal.aborted) return null;
    return depthTexture(applyStrokes(base, readStrokes(bag?.[PARAM.refine])));
  };

  /** The open photo's depth for a frame of core's, which waits for the photo's
   *  pixels where they are still to come, rather than be drawn without its blur,
   *  and is refused once another photo opens or Develop is left. */
  private async openBase(photo: PhotoRecord, choice: DepthChoice, signal: AbortSignal): Promise<DepthMap> {
    for (;;) {
      const pixels = this.host.openPhotoId() === photo.id ? this.sourcePixels() : null;
      try {
        return await this.base(this.host.photo(photo.id) ?? photo, choice, pixels, true);
      } catch (e) {
        if (!(e instanceof AwaitingPixels) || signal.aborted) throw e;
      }
      if (this.host.openPhotoId() !== photo.id || !this.host.inDevelop()) throw new Problem(NO_DEPTH_YET);
      if (this.sourcePixels()) continue;
      await new Promise<void>((resolve) => {
        this.waiting.push(resolve);
        signal.addEventListener("abort", () => resolve(), { once: true });
      });
    }
  }

  /** Photo `photoId`'s depth as its blur draws it (its own method, strokes
   *  laid over), for the Depth Range mask; null while it has none. Never
   *  estimates for a photo that isn't open. */
  async depthOf(photoId: string): Promise<DepthMap | null> {
    const photo = this.host.photo(photoId);
    if (!photo) return null;
    const open = photoId === this.host.openPhotoId();
    const bag = open ? this.host.openBag() : await this.host.savedBag(photoId);
    const choice = choiceOf(bag);
    if (!choice) return null;
    const strokes = readStrokes(bag?.[PARAM.refine]);
    const shown = this.shown;
    if (open && shown?.photoId === photoId && shown.sig === signatureOf(choice, this.sourceKey(photo), strokes)) return shown.map;
    try {
      return applyStrokes(await this.base(photo, choice, open ? this.sourcePixels() : null), strokes);
    } catch {
      return null;
    }
  }

  /** Sets the open photo's depth texture from its edit, when that changed:
   *  call it on every change of the open photo or its edit. One sync runs at
   *  a time; changes meanwhile run one more. */
  syncOpen(): Promise<void> {
    this.syncAgain = true;
    if (this.syncing) return this.syncing;
    this.syncing = (async () => {
      while (this.syncAgain) {
        this.syncAgain = false;
        try {
          await this.syncOnce();
        } catch (e) {
          if (e instanceof AwaitingPixels) continue;
          const message = e instanceof Error ? e.message : String(e);
          for (const l of this.errorListeners) l(message, e);
        }
      }
      // No await between the last check and this: a call meanwhile can't be lost.
      this.syncing = null;
    })();
    return this.syncing;
  }

  private async syncOnce(): Promise<void> {
    for (const go of this.waiting.splice(0)) go();
    const id = this.host.openPhotoId();
    const photo = id ? this.host.photo(id) : undefined;
    const bag = this.host.openBag();
    const choice = choiceOf(bag);
    const sourceKey = photo ? this.sourceKey(photo) : null;
    if (this.shown && (!choice || this.shown.photoId !== id || this.shown.sourceKey !== sourceKey)) {
      this.host.setTexture(this.shown.photoId, null);
      this.shown = null;
      this.changed();
    }
    if (!photo || !choice || sourceKey === null) return;
    const strokes = readStrokes(bag[PARAM.refine]);
    const sig = signatureOf(choice, sourceKey, strokes);
    if (this.shown?.sig === sig) return;
    const base = await this.base(photo, choice, this.sourcePixels());
    if (this.host.openPhotoId() !== photo.id || this.sourceKey(this.host.photo(photo.id) ?? photo) !== sourceKey) return;
    const map = applyStrokes(base, strokes);
    this.host.setTexture(photo.id, { ...depthTexture(map), version: ++this.version });
    this.shown = { photoId: photo.id, sourceKey, sig, map };
    const kept = `${photo.id}|${depthKey(choice, sourceKey)}`;
    if (choice.method === "model" && !this.kept.has(kept)) {
      this.host.putOpenPhotoData(madeAgainKey(choice.estimate), encodeDepth(base, sourceKey));
      this.kept.add(kept);
    }
    this.changed();
    const found = foundIn(this.host.contentsRevision(photo));
    if (choice.method === "model" && bag[PARAM.found] !== found) {
      this.host.setBag({ [PARAM.found]: found });
      await this.host.commit("Lens Blur: depth found");
    }
  }

  private openPhoto(): PhotoRecord {
    const id = this.host.openPhotoId();
    const photo = id ? this.host.photo(id) : undefined;
    if (!photo) throw new Problem("Open a photo in Develop first.");
    return photo;
  }

  /** The open photo's depth method. */
  openMethod(): DepthMethod | null {
    return methodOf(this.host.openBag());
  }

  /** Makes the open photo's depth by `method` and records the method in its
   *  edit, as one undo step. A photo without a blur yet gets the starting
   *  amount, focused on what lies at the middle of the frame, unless
   *  `startBlur` is false (the depth is wanted for a mask). When another
   *  photo is open by the time the depth is made, it is kept for the photo it
   *  was made for and nothing is written. */
  async estimateOpen(method: DepthMethod, { startBlur = true }: { startBlur?: boolean } = {}): Promise<void> {
    const photo = this.openPhoto();
    const pixels = this.sourcePixels();
    if (!pixels) throw new Problem("The photo is still loading: try again in a moment.");
    const base = await this.base(photo, choose(method, this.host.openBag()), pixels);
    if (this.host.openPhotoId() !== photo.id) return;
    const bag = this.host.openBag();
    const patch: Record<string, unknown> = { [PARAM.method]: method };
    let detail = `${METHOD_NAMES[method]} depth`;
    if (startBlur && readParams(bag).amount === 0) {
      const band = autoBand(applyStrokes(base, readStrokes(bag[PARAM.refine])));
      Object.assign(patch, { [PARAM.amount]: START_AMOUNT, [PARAM.near]: band.near, [PARAM.far]: band.far });
      detail += ` · Blur ${START_AMOUNT}% · ${focalRangeDetail(band)}`;
    }
    this.host.setBag(patch);
    await this.host.commit("Lens Blur depth", detail);
  }

  /** Estimates the open photo's depth again from its own pixels, in place of
   *  the one it has, as one undo step; the depth it had stays kept for Undo.
   *  Nothing is written when the depth comes out the same, or when another
   *  photo, or another file of this one, is there by the time it is made. */
  async estimateAgain(): Promise<void> {
    const photo = this.openPhoto();
    const pixels = this.sourcePixels();
    if (!pixels) throw new Problem("The photo is still loading: try again in a moment.");
    const sourceKey = this.sourceKey(photo);
    const made = await this.estimateFrom(pixels);
    const name = depthName(made);
    const stillThere = () => {
      const now = this.host.photo(photo.id);
      return this.host.openPhotoId() === photo.id && now !== undefined && this.sourceKey(now) === sourceKey;
    };
    if (!stillThere()) return;
    const current = choose("model", this.host.openBag());
    const had = this.bases.get(depthKey(current, sourceKey)) ?? (await this.keptEstimate(photo, current.estimate));
    if (!stillThere() || (had && depthName(had) === name)) return;
    this.remember(depthKey({ method: "model", estimate: name }, sourceKey), made);
    this.host.setBag({ [PARAM.method]: "model", [PARAM.estimate]: name });
    // Drawn before the step is stored, so the grid preview made of it has the new depth.
    await this.syncOpen();
    if (this.host.openPhotoId() === photo.id) await this.host.commit("Lens Blur depth", "Estimated again");
  }

  /** Writes the open photo's refine strokes; ends the undo step when
   *  `commit` is given. */
  async refine(strokes: DepthStroke[], commit?: string): Promise<void> {
    this.openPhoto();
    this.host.setBag({ [PARAM.refine]: strokes.length > 0 ? strokes : undefined });
    if (commit) await this.host.commit(commit);
  }

  /** The open photo's depth as drawn (strokes laid over), once set; null
   *  otherwise. For picking the focus and drawing the histogram. */
  openMap(): DepthMap | null {
    return this.shown && this.shown.photoId === this.host.openPhotoId() ? this.shown.map : null;
  }

  histogram(bins: number): number[] | null {
    const map = this.openMap();
    return map ? depthHistogram(map, bins) : null;
  }

  dispose(): void {
    if (this.shown) this.host.setTexture(this.shown.photoId, null);
    this.estimator?.dispose();
    this.estimator = null;
    this.listeners.clear();
    this.errorListeners.clear();
    this.bases.clear();
    this.waiting = [];
    this.shown = null;
  }
}
