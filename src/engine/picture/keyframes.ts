/** How a track's samples become keyframes. */
export type TrackStyle = {
  /** How far each channel may drift from its samples. */
  readonly tolerance: readonly number[];
  /** A keyframe's declarations for one sample. */
  readonly css: (value: readonly number[]) => string;
  /** The first channel jumps where it changes by more than this from one frame to the next. */
  readonly jump?: number;
};

/** The animation of one picture: tracks of keyframes, and the classes that play them. */
export type MotionSheet = {
  /** Keeps a track, one sample a frame, and returns its name; "" when nothing moves. */
  readonly track: (samples: readonly (readonly number[])[], style: TrackStyle) => string;
  /** The class that plays these tracks together; "" when there are none. */
  readonly classes: (tracks: readonly string[]) => string;
  readonly css: () => string;
};

/** What a jump takes, as a share of a frame: too short for any screen to show a moment of it. */
const JUMP = 0.005;

type Frame = { readonly at: number; readonly value: readonly number[] };

/**
 * Collects a picture's animation as CSS (decision 113). Every track loops
 * over the whole picture's `seconds`, so all of them stay together, and holds
 * its last value until the picture starts again. Things that move alike share
 * a track.
 */
export const motionSheet = ({
  fps,
  seconds,
}: {
  readonly fps: number;
  readonly seconds: number;
}): MotionSheet => {
  const tracks = new Map<string, string>();
  const rules = new Map<string, string>();
  const named = (names: Map<string, string>, key: string, prefix: string): string => {
    const name = names.get(key) ?? `${prefix}${names.size.toString(36)}`;
    names.set(key, name);
    return name;
  };
  const loop = `${Number(seconds.toFixed(4))}s linear infinite`;
  // Fine enough that a fast camera is not a pixel behind late in a long picture.
  const percent = (frame: number) => Number(((frame / fps / seconds) * 100).toFixed(3));

  return {
    track: (samples, { tolerance, css, jump }) => {
      const first = samples[0] ?? [];
      if (samples.every((v) => distance(v, first, tolerance) <= 0.5)) return "";
      const frames = runs(samples, jump).flatMap(({ from, until }, i, all): Frame[] => {
        const kept = simplified(samples, from, until, tolerance);
        const last = samples[until] ?? [];
        return i < all.length - 1 ? [...kept, { at: until + 1 - JUMP, value: last }] : kept;
      });
      const written = frames
        .map(({ at, value }) => ({ at, look: bare(css(value)) }))
        // Between two that say the same, a third says nothing.
        .filter(({ look }, i, all) => look !== all[i - 1]?.look || look !== all[i + 1]?.look);
      const body = written
        .map(
          ({ at, look }, i) => `${percent(at)}%${i === written.length - 1 ? ",to" : ""}{${look}}`,
        )
        .join("");
      return named(tracks, body, "k");
    },
    classes: (names) => {
      const played = names
        .filter(Boolean)
        .map((name) => `${name} ${loop}`)
        .join(",");
      return played && named(rules, played, "a");
    },
    css: () =>
      [
        ...[...rules].map(([played, name]) => `.${name}{animation:${played}}`),
        ...[...tracks].map(([body, name]) => `@keyframes ${name}{${body}}`),
      ].join(""),
  };
};

/** A declaration without the zeros CSS does not need: `.5` for `0.5`. */
const bare = (look: string): string => look.replace(/(?<![\d.])0\./g, ".");

/** How far apart two samples are, in tolerances, in the channel where they are furthest. */
const distance = (
  a: readonly number[],
  b: readonly number[],
  tolerance: readonly number[],
): number => Math.max(...tolerance.map((t, k) => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) / t));

/** The stretches of samples between the jumps. */
const runs = (
  samples: readonly (readonly number[])[],
  jump: number | undefined,
): { readonly from: number; readonly until: number }[] => {
  const starts = [0];
  if (jump !== undefined)
    for (let i = 1; i < samples.length; i++)
      if (Math.abs((samples[i]?.[0] ?? 0) - (samples[i - 1]?.[0] ?? 0)) > jump) starts.push(i);
  return starts.map((from, i) => ({ from, until: (starts[i + 1] ?? samples.length) - 1 }));
};

/** The fewest samples whose straight lines stay within the tolerance of the rest (Ramer, Douglas and Peucker's way). */
const simplified = (
  samples: readonly (readonly number[])[],
  from: number,
  until: number,
  tolerance: readonly number[],
): Frame[] => {
  const keep = new Set([from, until]);
  const spans: [number, number][] = [[from, until]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [a, b] = span;
    const [start, end] = [samples[a] ?? [], samples[b] ?? []];
    let worst = 1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const straight = start.map((v, k) => v + (((end[k] ?? 0) - v) * (i - a)) / (b - a));
      const away = distance(samples[i] ?? [], straight, tolerance);
      if (away > worst) [worst, at] = [away, i];
    }
    if (at >= 0) {
      keep.add(at);
      spans.push([a, at], [at, b]);
    }
  }
  return [...keep].sort((a, b) => a - b).map((at) => ({ at, value: samples[at] ?? [] }));
};
