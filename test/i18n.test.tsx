// Lens Blur in the interface's language (Safelight 3.2.11, #326). Its text is
// keyed by the English: the panel and the Depth Range controls read it through
// api.i18n, what it registers (the panel's title, the mask component's label)
// Safelight translates under the same keys, and what goes wrong is a Problem
// whose English is the key. Every locale file translates every key the
// extension shows.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { activate, deactivate, PANEL_ID } from "../src/index";
import { PARAM, SHAPES } from "../src/params";
import { ui } from "../src/store";
import manifest from "../safelight.json";
import { fakeApi, type Rig } from "./support/fake-api";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES = join(ROOT, "locales");
const locale = (code: string): Record<string, string> => JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const WITH_DEPTH = { [PARAM.method]: "simple", [PARAM.amount]: 50, [PARAM.near]: 0.6, [PARAM.far]: 0.5 };
const STROKE = [{ dir: 1, amount: 1, feather: 0, dabs: [0.5, 0.5, 0.1] }];

let running = false;

function start(rig: Rig): Rig {
  activate(rig.api);
  running = true;
  return rig;
}

afterEach(() => {
  cleanup();
  if (running) deactivate();
  running = false;
});

function panelOf(rig: Rig) {
  const panel = rig.panels.find((p) => p.id === PANEL_ID);
  if (!panel) throw new Error("no panel");
  return panel.component;
}

/** Every Problem's English in the source: a literal, or a constant of the file. */
function problemKeys(): string[] {
  const keys: string[] = [];
  const files = (dir: string): string[] =>
    readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
  for (const file of files("src")) {
    const text = readFileSync(join(ROOT, file), "utf8");
    for (const m of text.matchAll(/new Problem\(\s*(?:"((?:[^"\\]|\\.)*)"|(\w+))/g)) {
      if (m[1] !== undefined) keys.push(JSON.parse(`"${m[1]}"`));
      else {
        const constant = text.match(new RegExp(`const ${m[2]} = "((?:[^"\\\\]|\\\\.)*)"`));
        if (!constant) throw new Error(`${file}: no constant ${m[2]}`);
        keys.push(JSON.parse(`"${constant[1]}"`));
      }
    }
  }
  return keys;
}

/** Every key Lens Blur shows: what it registers, what its panel and the Depth
 *  Range controls ask for in every state they have, and every Problem. */
function shownKeys(): Set<string> {
  const keys = new Set<string>([manifest.name, ...problemKeys()]);
  const bare = fakeApi();
  activate(bare.api);
  for (const p of bare.panels) keys.add(p.title);
  for (const k of bare.maskKinds.values()) keys.add(k.label);
  const Panel = panelOf(bare);
  const kind = [...bare.maskKinds.values()][0];
  const Controls = kind.Controls;
  if (!Controls) throw new Error("no Depth Range controls");
  render(<Panel />);
  render(<Controls values={kind.create()} setValues={() => undefined} commit={() => undefined} />);
  for (const busy of ["download", "estimate"] as const) act(() => ui().setState({ busy, error: "offline" }));
  cleanup();
  for (const k of bare.asked) keys.add(k);
  deactivate();

  for (const shape of SHAPES.keys()) {
    const rig = fakeApi({ ...WITH_DEPTH, [PARAM.shape]: shape, [PARAM.refine]: STROKE });
    activate(rig.api);
    const P = panelOf(rig);
    render(<P />);
    fireEvent.click(screen.getByText("Nearer"));
    const k = [...rig.maskKinds.values()][0];
    const C = k.Controls;
    if (C) render(<C values={k.create()} setValues={() => undefined} commit={() => undefined} />);
    cleanup();
    deactivate();
    for (const key of rig.asked) keys.add(key);
  }
  const estimated = fakeApi({ ...WITH_DEPTH, [PARAM.method]: "model" });
  activate(estimated.api);
  const Estimated = panelOf(estimated);
  render(<Estimated />);
  cleanup();
  deactivate();
  for (const key of estimated.asked) keys.add(key);
  return keys;
}

describe("Lens Blur in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", () => {
    const keys = [...shownKeys()].sort();
    for (const code of manifest.languages.available) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("labels the panel in the language in use, and keeps Undo's step names in English", () => {
    const fr = locale("fr");
    const rig = start(fakeApi(WITH_DEPTH, { language: "fr", messages: fr }));
    const Panel = panelOf(rig);
    const { container } = render(<Panel />);
    const amount = rig.sliders(container).find((s) => s.label === fr["Blur amount"]);
    expect(amount).toBeTruthy();
    expect(screen.getByText(fr.Pick)).toBeTruthy();
    expect(rig.markerStrip(fr["Focal range"]).handleLabels).toEqual([fr["Near edge"], fr["Far edge"]]);
    act(() => amount?.onCommit?.());
    expect(rig.commits).toEqual(["Lens Blur: Blur amount"]);
  });

  it("says what went wrong in the language in use", async () => {
    const de = locale("de");
    const rig = start(fakeApi({}, { language: "de", messages: de }));
    act(() => rig.api.stores.useDevelopStore.setState({ photoId: null }));
    const Panel = panelOf(rig);
    render(<Panel />);
    fireEvent.click(screen.getByText(de["Simple depth"]));
    await waitFor(() => expect(screen.getByText(de["Open a photo in Develop first."])).toBeTruthy());
  });
});
