// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { LensBlurController, sourceKeyOf, type ControllerHost, type PhotoRecord } from "../src/controller";
import type { DepthEstimator, Pixels } from "../src/depth/estimator";
import { MODEL, downloadModel, loadModel, sha256Hex } from "../src/depth/model-file";
import { DEPTH_DATA_KEY, decodeDepth, encodeDepth, madeAgainKey } from "../src/depth/photo-data";
import type { ModelStore } from "../src/depth/store";
import type { DepthStroke } from "../src/depth/strokes";
import { PARAM, START_AMOUNT } from "../src/params";
import type { StageTextureData } from "../src/safelight";

const A: PhotoRecord = { id: "0b9c4e1e-1111-4222-8333-944455556666", relPath: "a/IMG_1.CR2", fileSize: 1000, rotation: 0 };
const B: PhotoRecord = { id: "7d1f0000-1111-4222-8333-944455556666", relPath: "a/IMG_2.CR2", fileSize: 2000, rotation: 0 };
const COPY: PhotoRecord = { id: "c0b9c4e1-1111-4222-8333-944455556666", relPath: A.relPath, fileSize: A.fileSize, rotation: 0, copyOf: A.id };
const PIXELS: Pixels = { data: new Uint8ClampedArray(64 * 48 * 4).fill(128), width: 64, height: 48 };
/** The open photo's pixels as Safelight answers them: the same object until others arrive. */
const pixels = (): Pixels => ({ ...PIXELS });
const STROKE: DepthStroke = { dir: 1, amount: 1, feather: 0, dabs: [0.5, 0.5, 0.2] };
const FLAT = (v: number) => ({ width: 16, height: 12, data: new Float32Array(16 * 12).fill(v) });

function modelStore(model: ArrayBuffer | null): ModelStore & { reads: number } {
  let kept = model;
  const s = {
    reads: 0,
    hasModel: async () => kept !== null,
    getModel: async () => {
      s.reads++;
      return kept;
    },
    putModel: async (_: string, bytes: ArrayBuffer) => void (kept = bytes),
    deleteModel: async () => void (kept = null),
  };
  return s;
}

interface RigOptions {
  model?: boolean;
  saved?: Record<string, Record<string, unknown>>;
  data?: Record<string, Uint8Array>;
  estimate?: (p: Pixels) => Promise<ReturnType<typeof FLAT>>;
}

function rig(opts: RigOptions = {}) {
  let open: string | null = A.id;
  let inDevelop = true;
  let source = pixels();
  const contents: Record<string, string> = {};
  const bags: Record<string, Record<string, unknown>> = { [A.id]: {}, [B.id]: {}, [COPY.id]: {} };
  const textures = new Map<string, StageTextureData>();
  const log: string[] = [];
  const estimates: Pixels[] = [];
  const data: Record<string, Uint8Array> = { ...opts.data };
  const estimator: DepthEstimator = {
    estimate: async (p) => {
      estimates.push(p);
      return (opts.estimate ?? (async () => FLAT(0.3)))(p);
    },
    dispose: () => undefined,
  };
  const host: ControllerHost = {
    photo: (id) => [A, B, COPY].find((p) => p.id === id),
    openPhotoId: () => open,
    inDevelop: () => inDevelop,
    openBag: () => (open ? bags[open] : {}),
    setBag: (patch) => {
      if (!open) return;
      log.push(`set ${open.slice(0, 2)} ${Object.keys(patch).join(",")}`);
      const next = { ...bags[open], ...patch };
      for (const [k, v] of Object.entries(patch)) if (v === undefined) delete next[k];
      bags[open] = next;
    },
    commit: async (label, detail) => void log.push(`commit ${open?.slice(0, 2)} ${label}${detail ? ` | ${detail}` : ""}`),
    contentsRevision: (photo) => contents[photo.copyOf ?? photo.id],
    sourcePixels: () => source,
    renderPixels: vi.fn(async () => ({ data: new Uint8ClampedArray(32 * 24 * 4), width: 32, height: 24 })),
    savedBag: async (id) => opts.saved?.[id] ?? null,
    photoData: async (key, id) => data[key === DEPTH_DATA_KEY ? id : `${id}/${key}`] ?? null,
    putOpenPhotoData: (key, bytes) => {
      log.push(`keep ${open?.slice(0, 2)}`);
      if (open) data[key === DEPTH_DATA_KEY ? open : `${open}/${key}`] = bytes;
    },
    setTexture: (id, tex) => {
      if (tex) textures.set(id, tex);
      else textures.delete(id);
    },
    network: { fetch: async () => new Response(new Uint8Array([1])) },
  };
  const store = modelStore(opts.model ? new ArrayBuffer(8) : null);
  const controller = new LensBlurController(host, store, () => estimator);
  return {
    controller,
    host,
    log,
    estimates,
    textures,
    data,
    bag: (id = A.id) => bags[id],
    open: (id: string | null) => (open = id),
    showDevelop: (shown: boolean) => void (inDevelop = shown),
    /** Another program saves over a photo's file, and Safelight reads it again. */
    save: (id: string, revision: string) => void (contents[id] = revision),
    /** The open photo's source arrives. */
    arrive: () => void (source = pixels()),
    setBag: (id: string, patch: Record<string, unknown>) => (bags[id] = { ...bags[id], ...patch }),
  };
}

const signal = () => new AbortController().signal;
const centre = (t: StageTextureData) => t.data[Math.floor(t.height / 2) * t.width + Math.floor(t.width / 2)];

describe("estimating the open photo's depth", () => {
  it("records the method with a first blur focused on the middle, as one step", async () => {
    const r = rig();
    await r.controller.estimateOpen("simple");
    expect(r.log).toEqual([
      `set 0b ${[PARAM.method, PARAM.amount, PARAM.near, PARAM.far].join(",")}`,
      expect.stringMatching(/^commit 0b Lens Blur depth \| Simple depth · Blur 50% · Near \d+% · Far \d+%$/),
    ]);
    expect(r.bag()[PARAM.method]).toBe("simple");
    expect(r.bag()[PARAM.amount]).toBe(START_AMOUNT);
  });

  it("keeps a blur already set, changing only the method", async () => {
    const r = rig();
    r.setBag(A.id, { [PARAM.amount]: 30, [PARAM.near]: 0.9 });
    await r.controller.estimateOpen("simple");
    expect(r.bag()[PARAM.amount]).toBe(30);
    expect(r.bag()[PARAM.near]).toBe(0.9);
  });

  it("writes nothing into another photo opened while the estimate ran, and keeps the estimate for its own", async () => {
    let finish!: () => void;
    const r = rig({ model: true, estimate: () => new Promise((resolve) => (finish = () => resolve(FLAT(0.4)))) });
    const running = r.controller.estimateOpen("model");
    await new Promise((resolve) => setTimeout(resolve, 0));
    r.open(B.id);
    finish();
    await running;
    expect(r.bag(B.id)).toEqual({});
    expect(r.bag(A.id)).toEqual({});
    expect(r.log).toEqual([]);
    r.open(A.id);
    await r.controller.estimateOpen("model");
    expect(r.estimates).toHaveLength(1);
    expect(r.bag()[PARAM.method]).toBe("model");
  });

  it("asks for the model before it estimates with it", async () => {
    const r = rig();
    await expect(r.controller.estimateOpen("model")).rejects.toThrow(/isn't downloaded/);
  });
});

// Lens Blur before 1.3.3 could keep another photo's depth with a photo.
describe("estimating the open photo's depth again", () => {
  const WRONG = { width: 64, height: 48, data: new Float32Array(64 * 48).fill(0.9) };
  async function wrong(estimate: RigOptions["estimate"] = async () => FLAT(0.2)) {
    const r = rig({ model: true, data: { [A.id]: encodeDepth(WRONG, sourceKeyOf(A)) }, estimate });
    r.setBag(A.id, { [PARAM.method]: "model", [PARAM.amount]: 30, [PARAM.near]: 0.8 });
    await r.controller.syncOpen();
    return r;
  }
  const drawn = (r: Awaited<ReturnType<typeof wrong>>) => (centre(r.textures.get(A.id)!) - 0.5) * 2;

  it("replaces a depth kept from another photo, as one step that changes nothing else", async () => {
    const r = await wrong();
    expect(drawn(r)).toBeCloseTo(0.9, 3);
    await r.controller.estimateAgain();
    expect(r.estimates).toHaveLength(1);
    expect(drawn(r)).toBeCloseTo(0.2, 3);
    expect(r.log.filter((l) => l.startsWith("commit"))).toEqual(["commit 0b Lens Blur depth | Estimated again"]);
    expect(r.bag()).toEqual({ [PARAM.method]: "model", [PARAM.amount]: 30, [PARAM.near]: 0.8, [PARAM.estimate]: expect.any(String) });
  });

  it("brings the old depth back on undo and the new one on redo, after a restart too", async () => {
    const r = await wrong();
    const before = { ...r.bag() };
    await r.controller.estimateAgain();
    const after = { ...r.bag() };
    r.setBag(A.id, { [PARAM.estimate]: undefined });
    await r.controller.syncOpen();
    expect(drawn(r)).toBeCloseTo(0.9, 3);
    r.setBag(A.id, after);
    await r.controller.syncOpen();
    expect(drawn(r)).toBeCloseTo(0.2, 3);
    expect(r.estimates).toHaveLength(1);

    const restarted = rig({ data: r.data, saved: { [A.id]: after, [COPY.id]: after } });
    restarted.open(B.id);
    const kept = await restarted.controller.provide(A.id, signal());
    expect((centre(kept!) - 0.5) * 2).toBeCloseTo(0.2, 3);
    expect(await restarted.controller.provide(COPY.id, signal())).toEqual(kept);
    const undone = rig({ data: r.data, saved: { [A.id]: before } });
    undone.open(B.id);
    expect((centre((await undone.controller.provide(A.id, signal()))!) - 0.5) * 2).toBeCloseTo(0.9, 3);
  });

  it("keeps the painted corrections over the new depth", async () => {
    const r = await wrong();
    r.setBag(A.id, { [PARAM.refine]: [STROKE] });
    await r.controller.estimateAgain();
    expect(r.bag()[PARAM.refine]).toEqual([STROKE]);
    expect(drawn(r)).toBeGreaterThan(0.21);
  });

  it("writes and keeps nothing when the depth comes out the same", async () => {
    const r = await wrong();
    await r.controller.estimateAgain();
    const { log, data } = r;
    const [steps, kept] = [log.length, Object.keys(data).length];
    await r.controller.estimateAgain();
    expect(r.estimates).toHaveLength(2);
    expect(log).toHaveLength(steps);
    expect(Object.keys(data)).toHaveLength(kept);
    const right = await wrong(async () => WRONG);
    await right.controller.estimateAgain();
    expect(right.log).toEqual([]);
  });

  it("writes nothing when another photo is open by the time it is made", async () => {
    let finish!: () => void;
    const r = await wrong(() => new Promise((resolve) => (finish = () => resolve(FLAT(0.2)))));
    const running = r.controller.estimateAgain();
    await new Promise((resolve) => setTimeout(resolve, 0));
    r.open(B.id);
    finish();
    await running;
    expect(r.log).toEqual([]);
    expect(Object.keys(r.data)).toEqual([A.id]);
  });

  it("is made anew for a photo saved again since, and never read from a name that isn't one", async () => {
    const r = await wrong();
    await r.controller.estimateAgain();
    r.save(A.id, "abc.1");
    r.controller.sourceChanged();
    r.arrive();
    await r.controller.syncOpen();
    expect(r.estimates).toHaveLength(2);
    r.setBag(A.id, { [PARAM.estimate]: "../x" });
    expect(madeAgainKey("1abc")).toBe("depth-model-1abc");
    await r.controller.syncOpen();
    expect(Object.keys(r.data).some((k) => k.includes(".."))).toBe(false);
  });
});

describe("the open photo's depth texture", () => {
  it("is set from the photo's own edit, strokes over it, and kept with the photo once for the model", async () => {
    const r = rig({ model: true });
    r.setBag(A.id, { [PARAM.method]: "model" });
    await r.controller.syncOpen();
    const plain = centre(r.textures.get(A.id)!);
    r.setBag(A.id, { [PARAM.refine]: [STROKE] });
    await r.controller.syncOpen();
    expect(centre(r.textures.get(A.id)!)).toBeGreaterThan(plain);
    expect(r.log.filter((l) => l.startsWith("keep"))).toEqual(["keep 0b"]);
    expect(decodeDepth(r.data[A.id], sourceKeyOf(A))?.width).toBe(64);
    expect(r.estimates).toHaveLength(1);
  });

  it("never keeps the simple depth", async () => {
    const r = rig();
    r.setBag(A.id, { [PARAM.method]: "simple" });
    await r.controller.syncOpen();
    expect(r.textures.has(A.id)).toBe(true);
    expect(r.data[A.id]).toBeUndefined();
  });

  it("is let go when another photo opens, and the new one gets its own", async () => {
    const r = rig();
    r.setBag(A.id, { [PARAM.method]: "simple" });
    await r.controller.syncOpen();
    r.open(B.id);
    await r.controller.syncOpen();
    expect([...r.textures.keys()]).toEqual([]);
    r.setBag(B.id, { [PARAM.method]: "simple" });
    await r.controller.syncOpen();
    expect([...r.textures.keys()]).toEqual([B.id]);
  });

  it("isn't set on a photo opened while its depth was made", async () => {
    let finish!: () => void;
    const r = rig({ model: true, estimate: () => new Promise((resolve) => (finish = () => resolve(FLAT(0.4)))) });
    r.setBag(A.id, { [PARAM.method]: "model" });
    const syncing = r.controller.syncOpen();
    await new Promise((resolve) => setTimeout(resolve, 0));
    r.open(B.id);
    finish();
    await syncing;
    expect(r.textures.size).toBe(0);
    expect(r.data[B.id]).toBeUndefined();
  });

  it("waits quietly for the open photo's pixels instead of reporting no depth", async () => {
    const r = rig({ model: true });
    const errors: string[] = [];
    r.controller.onError((e) => errors.push(e));
    const pixels = r.host.sourcePixels;
    r.host.sourcePixels = () => null;
    r.setBag(A.id, { [PARAM.method]: "model" });
    await r.controller.syncOpen();
    expect(errors).toEqual([]);
    expect(r.textures.size).toBe(0);
    r.host.sourcePixels = pixels;
    await r.controller.syncOpen();
    expect(r.textures.has(A.id)).toBe(true);
  });

  it("reports why it couldn't be made", async () => {
    const r = rig();
    const errors: string[] = [];
    r.controller.onError((e) => errors.push(e));
    r.setBag(A.id, { [PARAM.method]: "model" });
    await r.controller.syncOpen();
    expect(errors[0]).toMatch(/isn't downloaded/);
  });
});

describe("another photo's depth, for core's provider", () => {
  it("is made from that photo's own saved edit and its own kept depth", async () => {
    const mine = encodeDepth(FLAT(0.8), sourceKeyOf(B));
    const r = rig({ saved: { [B.id]: { [PARAM.method]: "model", [PARAM.refine]: [STROKE] } }, data: { [B.id]: mine } });
    const tex = await r.controller.provide(B.id, signal());
    expect(tex?.width).toBe(16);
    expect(centre(tex!)).toBeGreaterThan(0.5 + 0.5 * 0.8);
    expect(r.estimates).toHaveLength(0);
  });

  it("borrows nothing from a photo its edit was pasted from: without its own depth it has none", async () => {
    const r = rig({ model: true, saved: { [B.id]: { [PARAM.method]: "model" } }, data: { [A.id]: encodeDepth(FLAT(0.8), sourceKeyOf(A)) } });
    await expect(r.controller.provide(B.id, signal())).rejects.toThrow(/no depth for this photo yet.*open it in Develop/);
    expect(r.estimates).toHaveLength(0);
  });

  it("shares its original's kept depth with a virtual copy, which shares its source", async () => {
    const r = rig({ saved: { [COPY.id]: { [PARAM.method]: "model" } }, data: { [A.id]: encodeDepth(FLAT(0.8), sourceKeyOf(A)) } });
    const tex = await r.controller.provide(COPY.id, signal());
    expect(centre(tex!)).toBeCloseTo(0.9, 3);
  });

  it("reads no depth kept for another source (a rotated or replaced file)", async () => {
    const r = rig({ saved: { [B.id]: { [PARAM.method]: "model" } }, data: { [B.id]: encodeDepth(FLAT(0.8), "other") } });
    await expect(r.controller.provide(B.id, signal())).rejects.toThrow(/no depth/);
  });

  it("makes the simple depth from a rendering of the photo", async () => {
    const r = rig({ saved: { [B.id]: { [PARAM.method]: "simple" } } });
    const tex = await r.controller.provide(B.id, signal());
    expect(r.host.renderPixels).toHaveBeenCalledWith(B.id);
    expect(tex?.width).toBe(32);
  });

  it("refuses a photo whose blur was pasted without any depth of its own, saying so", async () => {
    const r = rig({ saved: { [B.id]: { [PARAM.amount]: 40, [PARAM.near]: 0.6 } } });
    await expect(r.controller.provide(B.id, signal())).rejects.toThrow(/no depth for this photo yet.*open it in Develop/);
  });

  // Core asks for the open photo's depth too (its thumbnail, an export) and
  // may ask before the photo's pixels arrive: the simple depth needs only the
  // photo's shape, which a rendering gives, so the frame isn't failed.
  it("makes the open photo's simple depth from a rendering while its pixels are still loading", async () => {
    const r = rig();
    r.host.sourcePixels = () => null;
    r.setBag(A.id, { [PARAM.method]: "simple", [PARAM.amount]: 50 });
    const syncing = r.controller.syncOpen();
    const tex = await r.controller.provide(A.id, signal());
    await syncing;
    expect(r.host.renderPixels).toHaveBeenCalledWith(A.id);
    expect(tex?.width).toBe(32);
  });

  it("is none for a photo without a Lens Blur", async () => {
    const r = rig({ saved: { [B.id]: { [PARAM.near]: 0.6 } } });
    expect(await r.controller.provide(B.id, signal())).toBeNull();
    expect(await r.controller.provide("no-such-photo", signal())).toBeNull();
  });
});

describe("a photo whose file was saved again", () => {
  const SAVED = "c7028d94d949fde5.mybb2eqc";
  const MODEL_BLUR = { [PARAM.method]: "model", [PARAM.amount]: 50 };
  /** The key 1.3.1 kept A's depth under. */
  const KEPT_KEY = "0b9c4e1e-1111-4222-8333-944455556666|a/IMG_1.CR2|1000|0";
  /** The depth 1.3.1 kept of the open photo A, blurred with it. */
  const released = () => {
    const r = rig({ model: true, data: { [A.id]: encodeDepth(FLAT(0.8), KEPT_KEY) } });
    r.setBag(A.id, MODEL_BLUR);
    return r;
  };
  const savedAgain = (r: ReturnType<typeof rig>) => {
    r.save(A.id, SAVED);
    r.controller.sourceChanged();
  };

  it("draws a photo that wasn't with the depth 1.3.1 kept, and keeps nothing anew", async () => {
    const r = released();
    await r.controller.syncOpen();
    expect(centre(r.textures.get(A.id)!)).toBeCloseTo(0.9, 3);
    expect(r.estimates).toEqual([]);
    expect(r.log).toEqual([]);
  });

  it("has its depth estimated again and kept, its strokes laid over", async () => {
    const r = released();
    r.setBag(A.id, { [PARAM.refine]: [STROKE] });
    await r.controller.syncOpen();
    savedAgain(r);
    r.arrive();
    await r.controller.syncOpen();
    expect(r.estimates).toHaveLength(1);
    expect(centre(r.textures.get(A.id)!)).toBeGreaterThan(0.65);
    expect(r.log).toEqual(["keep 0b", `set 0b ${PARAM.found}`, "commit 0b Lens Blur: depth found"]);
    const next = new LensBlurController(r.host, modelStore(null));
    await next.syncOpen();
    expect(next.openMap()).not.toBeNull();
    expect(r.estimates).toHaveLength(1);
  });

  it("waits for the new pixels: neither the old depth nor one made of the old pixels is drawn", async () => {
    const r = released();
    const errors: string[] = [];
    r.controller.onError((e) => errors.push(e));
    await r.controller.syncOpen();
    savedAgain(r);
    await r.controller.syncOpen();
    expect(r.textures.size).toBe(0);
    expect(r.controller.openMap()).toBeNull();
    expect(await r.controller.depthOf(A.id)).toBeNull();
    await expect(r.controller.estimateOpen("model")).rejects.toThrow(/still loading/);
    expect(r.estimates).toEqual([]);
    r.arrive();
    await r.controller.syncOpen();
    expect(r.estimates).toHaveLength(1);
    expect(r.textures.has(A.id)).toBe(true);
    expect(errors).toEqual([]);
  });

  it("has a frame that asks for its depth meanwhile (its grid preview, an export) wait for it", async () => {
    const r = released();
    await r.controller.syncOpen();
    savedAgain(r);
    const asked = r.controller.provide(A.id, signal());
    await r.controller.syncOpen();
    r.arrive();
    void r.controller.syncOpen();
    expect(centre((await asked)!)).toBeCloseTo(0.65, 2);
    await r.controller.syncOpen();
    expect(r.estimates).toHaveLength(1);
  });

  it("refuses that frame when the photo is left before its pixels arrive, and stops waiting when nothing needs it", async () => {
    const r = released();
    savedAgain(r);
    const asked = r.controller.provide(A.id, signal());
    const abort = new AbortController();
    const unneeded = r.controller.provide(A.id, abort.signal);
    await new Promise((resolve) => setTimeout(resolve, 0));
    abort.abort();
    await expect(unneeded).rejects.toThrow();
    r.open(B.id);
    void r.controller.syncOpen();
    await expect(asked).rejects.toThrow(/no depth for this photo yet|couldn't/);
  });

  it("is never estimated from the pixels of a photo opened while its frame waits", async () => {
    let finish = () => {};
    const slow = new Promise<void>((resolve) => (finish = resolve));
    const r = rig({ model: true, estimate: () => slow.then(() => FLAT(0.3)) });
    r.setBag(A.id, MODEL_BLUR);
    r.setBag(B.id, MODEL_BLUR);
    r.open(B.id);
    void r.controller.syncOpen();
    await vi.waitFor(() => expect(r.estimates).toHaveLength(1));
    r.open(A.id);
    r.controller.sourceChanged();
    const asked = r.controller.provide(A.id, signal()).catch((e: Error) => e.message);
    r.open(B.id);
    r.controller.sourceChanged();
    r.arrive();
    const synced = r.controller.syncOpen();
    finish();
    await synced;
    expect(await asked).toMatch(/no depth for this photo yet/);
    expect(r.estimates).toHaveLength(1);
  });

  it("refuses its frame in the Library, where its new pixels don't arrive, rather than have it wait", async () => {
    const r = released();
    r.showDevelop(false);
    savedAgain(r);
    await expect(r.controller.provide(A.id, signal())).rejects.toThrow(/no depth for this photo yet/);
    r.showDevelop(true);
    const asked = r.controller.provide(A.id, signal());
    await new Promise((resolve) => setTimeout(resolve, 0));
    r.showDevelop(false);
    void r.controller.syncOpen();
    await expect(asked).rejects.toThrow(/no depth for this photo yet/);
    expect(r.estimates).toEqual([]);
  });

  it("notes the contents its depth was found in once, so core draws the grid preview refused until then", async () => {
    const r = released();
    savedAgain(r);
    r.arrive();
    await r.controller.syncOpen();
    const first = r.bag()[PARAM.found];
    expect(first).toEqual(expect.any(Number));
    expect(Math.fround(first as number)).toBe(first);
    r.setBag(A.id, { [PARAM.refine]: [STROKE] });
    await r.controller.syncOpen();
    expect(r.log.filter((l) => l.startsWith("commit"))).toHaveLength(1);
    r.save(A.id, "05bc46639c409371.mybb2exm");
    r.controller.sourceChanged();
    r.arrive();
    await r.controller.syncOpen();
    expect(r.bag()[PARAM.found]).not.toBe(first);
    expect(r.log.filter((l) => l.startsWith("commit"))).toHaveLength(2);
  });

  it("is estimated though something asked for its depth just before the pixels arrived", async () => {
    const r = released();
    savedAgain(r);
    const asked = r.controller.depthOf(A.id);
    r.arrive();
    await Promise.all([asked, r.controller.syncOpen()]);
    expect(r.textures.has(A.id)).toBe(true);
  });

  it("makes the simple depth again too", async () => {
    const r = rig();
    r.setBag(A.id, { [PARAM.method]: "simple" });
    await r.controller.syncOpen();
    const before = r.textures.get(A.id);
    savedAgain(r);
    r.arrive();
    await r.controller.syncOpen();
    expect(r.textures.get(A.id)).not.toBe(before);
    expect(r.log).toEqual([]);
  });

  it("isn't drawn with its old depth while closed, nor is its virtual copy", async () => {
    const kept = encodeDepth(FLAT(0.8), KEPT_KEY);
    const r = rig({ saved: { [A.id]: MODEL_BLUR, [COPY.id]: MODEL_BLUR }, data: { [A.id]: kept } });
    r.open(B.id);
    r.save(A.id, SAVED);
    await expect(r.controller.provide(A.id, signal())).rejects.toThrow(/no depth for this photo yet/);
    await expect(r.controller.provide(COPY.id, signal())).rejects.toThrow(/no depth for this photo yet/);
  });

  it("isn't estimated from the pixels of the photo that was open before it", async () => {
    const r = rig({ model: true });
    r.setBag(B.id, MODEL_BLUR);
    r.open(B.id);
    r.controller.sourceChanged();
    await r.controller.syncOpen();
    expect(r.estimates).toEqual([]);
    r.arrive();
    await r.controller.syncOpen();
    expect(r.estimates).toHaveLength(1);
  });
});

describe("the depth model", () => {
  it("is checked for without being read", async () => {
    const store = modelStore(new ArrayBuffer(8));
    const r = new LensBlurController(rig().host, store, () => {
      throw new Error("no estimator");
    });
    expect(await r.hasModel()).toBe(true);
    expect(store.reads).toBe(0);
  });

  it("is checked again when loaded, and a damaged copy is thrown away", async () => {
    const store = modelStore(new Uint8Array([9, 9, 9]).buffer);
    await expect(loadModel(store)).rejects.toThrow(/damaged/);
    expect(await store.hasModel(MODEL.sha256)).toBe(false);
  });

  it("refuses a download that isn't the file expected, and says why one failed", async () => {
    const store = modelStore(null);
    await expect(downloadModel({ fetch: async () => new Response(new Uint8Array([1, 2, 3])) }, store)).rejects.toThrow(/isn't the expected file/);
    await expect(downloadModel({ fetch: async () => Promise.reject(new TypeError("offline")) }, store)).rejects.toThrow(/offline/);
    await expect(downloadModel({ fetch: async () => new Response("", { status: 404 }) }, store)).rejects.toThrow(/404/);
    expect(await sha256Hex(new Uint8Array([]).buffer)).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });
});

describe("depth kept with a photo", () => {
  it("reads back what was kept, for the same source only", () => {
    const map = { width: 3, height: 2, data: new Float32Array([0, 0.25, 0.5, 0.75, 1, 0.1]) };
    const back = decodeDepth(encodeDepth(map, "src"), "src")!;
    expect(back.width).toBe(3);
    for (let i = 0; i < 6; i++) expect(back.data[i]).toBeCloseTo(map.data[i], 4);
    expect(decodeDepth(encodeDepth(map, "src"), "other")).toBeNull();
    expect(decodeDepth(new Uint8Array([1, 2, 3]), "src")).toBeNull();
  });
});

describe("syncing the open photo", () => {
  it("loses no change made while a sync finishes", async () => {
    const r = rig();
    const first = r.controller.syncOpen();
    r.setBag(A.id, { [PARAM.method]: "simple" });
    void r.controller.syncOpen();
    await first;
    await r.controller.syncOpen();
    expect(r.textures.has(A.id)).toBe(true);
  });
});

describe("a photo's depth, for the Depth Range mask", () => {
  const mid = (m: { width: number; height: number; data: Float32Array }) => m.data[Math.floor(m.height / 2) * m.width + Math.floor(m.width / 2)];

  it("is none for a photo without a depth of its own, open or not", async () => {
    const r = rig({ saved: { [B.id]: { [PARAM.amount]: 40 } } });
    expect(await r.controller.depthOf(A.id)).toBeNull();
    expect(await r.controller.depthOf(B.id)).toBeNull();
    expect(await r.controller.depthOf("no-such-photo")).toBeNull();
  });

  it("is the open photo's depth with its strokes laid over, as the blur draws it", async () => {
    const r = rig({ model: true });
    r.setBag(A.id, { [PARAM.method]: "model" });
    const plain = mid((await r.controller.depthOf(A.id))!);
    r.setBag(A.id, { [PARAM.refine]: [STROKE] });
    const painted = mid((await r.controller.depthOf(A.id))!);
    expect(plain).toBeCloseTo(0.3, 4);
    expect(painted).toBeGreaterThan(plain);
    expect(r.estimates).toHaveLength(1);
  });

  it("is another photo's kept depth with its saved strokes, never estimated", async () => {
    const r = rig({ saved: { [B.id]: { [PARAM.method]: "model", [PARAM.refine]: [STROKE] } }, data: { [B.id]: encodeDepth(FLAT(0.5), sourceKeyOf(B)) } });
    expect(mid((await r.controller.depthOf(B.id))!)).toBeGreaterThan(0.5);
    expect(r.estimates).toHaveLength(0);
  });

  it("is none, without an error, for another photo whose depth was never kept", async () => {
    const r = rig({ model: true, saved: { [B.id]: { [PARAM.method]: "model" } } });
    expect(await r.controller.depthOf(B.id)).toBeNull();
    expect(r.estimates).toHaveLength(0);
  });

  it("is none while the open photo's pixels are still loading", async () => {
    const r = rig();
    r.host.sourcePixels = () => null;
    r.setBag(A.id, { [PARAM.method]: "simple" });
    expect(await r.controller.depthOf(A.id)).toBeNull();
  });
});

describe("estimating a depth for a mask only", () => {
  it("records the method and leaves the blur off", async () => {
    const r = rig();
    await r.controller.estimateOpen("simple", { startBlur: false });
    expect(r.log).toEqual([`set 0b ${PARAM.method}`, "commit 0b Lens Blur depth | Simple depth"]);
    expect(r.bag()[PARAM.amount]).toBeUndefined();
  });
});
