import type { EdgeGeometry } from "../edges/geometry.ts";
import type { State } from "../timeline.ts";
import type { MotionSheet } from "./keyframes.ts";
import type { Defs } from "./markup.ts";
import type { Samples } from "./sample.ts";
import type { Writer } from "./writing.ts";

/** Everything a part of the picture is drawn with. */
export type Pen = {
  readonly sheet: MotionSheet;
  readonly defs: Defs;
  readonly writer: Writer;
  readonly samples: Samples;
  /** The frame the picture rests at: what it shows without its animation. */
  readonly rest: number;
  /** The timeline's state at every sampled frame. */
  readonly states: readonly State[];
  /** The way every line on the stage goes, by its `data-id`. */
  readonly edges: ReadonlyMap<string, EdgeGeometry>;
  /** The ids the page's gradients have in the file, each copied there once. */
  readonly gradients: Map<string, string>;
  /** The stage's place on the page, and its size. */
  readonly stage: DOMRect;
};

/** What the picture shows of a list with a value for each frame, at rest. */
export const atRest = <T>(list: readonly T[], { rest }: Pick<Pen, "rest">): T => {
  const value = list[rest];
  if (value === undefined) throw new Error(`the picture has no frame ${rest}`);
  return value;
};
