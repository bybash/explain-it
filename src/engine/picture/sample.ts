import { colourOf } from "./colour.ts";

/** A CSS transform's six numbers. */
export type Matrix = readonly [number, number, number, number, number, number];

/** What an element looks like at one frame: everything the engine moves, except inside a line. */
export type Sample = {
  readonly opacity: number;
  readonly matrix: Matrix;
  /** An overlay's own `top`, which moves as a list of captions grows. */
  readonly top: number;
  /** The paint of a name tag's parts, which take their node's colour while it is the subject. */
  readonly fill?: string;
  readonly stroke?: string;
  /** How far a highlighted node glows, in pixels. */
  readonly glow: number;
};

export type Samples = {
  /** An element's samples, one a frame. */
  readonly of: (el: Element) => readonly Sample[];
  /** The colour an element glows in, when it ever does. */
  readonly glowOf: (el: Element) => string;
  /** Whether an element shows at any frame. */
  readonly seen: (el: Element) => boolean;
  readonly frames: number;
};

/** What the engine may change on an element from one moment to the next that a sample holds. */
const ATTRIBUTES: ReadonlySet<string> = new Set(["opacity", "visibility", "transform", "style"]);
const STYLES: ReadonlySet<string> = new Set([
  "opacity",
  "visibility",
  "transform",
  "top",
  "filter",
  "--solid",
]);
/** Whether a sample holds a style of this element: `top` only of an overlay, which moves by it. */
const sampled = (name: string, el: Element) =>
  STYLES.has(name) && (name !== "top" || el.matches(".overlay"));
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const GLOW = /^drop-shadow\((.*\)) 0px 0px ([\d.]+)px\)$/;

const nameOf = (el: Element) => `<${el.tagName} class="${el.getAttribute("class") ?? ""}">`;

/** Tells when the engine changes something no sample holds, so a new effect is never left out in silence. */
const changeGuard = (frame: Element) => {
  const observer = new MutationObserver(() => {});
  observer.observe(frame, {
    subtree: true,
    attributes: true,
    childList: true,
    characterData: true,
  });
  const styles = new Map<Element, Map<string, string>>();
  const stylesOf = (el: Element) => {
    const { style } = el as HTMLElement;
    return new Map([...style].map((name) => [name, style.getPropertyValue(name)]));
  };
  for (const el of frame.querySelectorAll("[style]")) styles.set(el, stylesOf(el));
  return {
    check: () => {
      for (const { type, target, attributeName } of observer.takeRecords()) {
        const el = target instanceof Element ? target : (target.parentElement ?? frame);
        // A line is drawn from its timeline state (edge.ts), not from its elements.
        if (el.closest(".edge") && !el.matches(".edge")) continue;
        const fail = (what: string) => {
          throw new Error(`the picture cannot animate ${what} of ${nameOf(el)}`);
        };
        if (type !== "attributes") fail("the contents");
        // Neither has samples: the floor is drawn once, and only an overlay's own place is read.
        if (el.closest(".floor")) fail(`"${attributeName}"`);
        if (!attributeName || !ATTRIBUTES.has(attributeName)) fail(`"${attributeName}"`);
        if (attributeName !== "style") continue;
        const [before, now] = [styles.get(el) ?? new Map<string, string>(), stylesOf(el)];
        for (const name of new Set([...before.keys(), ...now.keys()]))
          if (before.get(name) !== now.get(name) && !sampled(name, el)) fail(`"${name}"`);
        styles.set(el, now);
      }
    },
    stop: () => observer.disconnect(),
  };
};

/** Poses the stage at each of `times` and notes how each element looks then. */
export const sampleStage = (
  frame: HTMLElement,
  seek: (t: number) => void,
  times: readonly number[],
): Samples => {
  // The floor never moves, and a line's parts are drawn from its state.
  const elements = [...frame.querySelectorAll("*")].filter(
    (el) => !el.closest(".floor") && !(el.closest(".edge") && !el.matches(".edge")),
  );
  const samples = new Map<Element, Sample[]>(elements.map((el) => [el, []]));
  const glows = new Map<Element, string>();
  const tags = new Set(frame.querySelectorAll(".node-name, .node-name *"));
  const guard = changeGuard(frame);
  try {
    for (const t of times) {
      seek(t);
      guard.check();
      for (const [el, list] of samples) list.push(sampleOf(el, tags.has(el), glows));
    }
  } finally {
    guard.stop();
  }
  const of = (el: Element): readonly Sample[] => {
    const list = samples.get(el);
    if (!list) throw new Error(`the picture has no samples of ${nameOf(el)}`);
    return list;
  };
  return {
    of,
    glowOf: (el) => glows.get(el) ?? "",
    seen: (el) => of(el).some(({ opacity }) => opacity > 0),
    frames: times.length,
  };
};

const sampleOf = (el: Element, tag: boolean, glows: Map<Element, string>): Sample => {
  const style = getComputedStyle(el);
  const hidden = style.visibility === "hidden" || style.display === "none";
  const glow = style.filter === "none" ? null : GLOW.exec(style.filter);
  // A badge's shadow stays as it is; only a glow moves.
  if (glow?.[1]) glows.set(el, colourOf(glow[1]).hex);
  return {
    opacity: hidden ? 0 : Number(style.opacity),
    matrix: matrixOf(style.transform),
    top: el.matches(".overlay") ? Number.parseFloat(style.top) || 0 : 0,
    glow: glow ? Number(glow[2]) : 0,
    ...(tag ? { fill: style.fill, stroke: style.stroke } : {}),
  };
};

const matrixOf = (transform: string): Matrix => {
  if (transform === "none" || transform === "") return IDENTITY;
  const numbers = /^matrix\((.*)\)$/.exec(transform)?.[1]?.split(",").map(Number);
  if (numbers?.length !== 6)
    throw new Error(`the picture cannot draw the transform "${transform}"`);
  return numbers as unknown as Matrix;
};
