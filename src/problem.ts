// Lens Blur, a Safelight extension (GPL-3.0-or-later).
// What went wrong, worded for the person: the English text is the key of its
// translation (locales/), and a reason that comes from elsewhere (the
// network, the model's runtime) is a value filled in as it came.

export type ProblemValues = Readonly<Record<string, string | number>>;

export class Problem extends Error {
  constructor(
    readonly key: string,
    readonly values: ProblemValues = {},
  ) {
    super(key.replace(/\{(\w+)\}/g, (token, name: string) => (name in values ? String(values[name]) : token)));
  }
}

/** An error's text in the language in use: a Problem translated by `t`,
 *  anything else as it came. */
export function problemText(e: unknown, t: (key: string, values?: ProblemValues) => string): string {
  if (e instanceof Problem) return t(e.key, e.values);
  return e instanceof Error ? e.message : String(e);
}
