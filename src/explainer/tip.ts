// The tip that a stage's boxes can be clicked (decision 118): a page's own
// words over or under the picture, never part of what a video draws.

import { logoShowsOn } from "../engine/cards/show.ts";
import { logoBox, safeArea } from "../engine/overlays/regions.ts";
import type { Config } from "../schema/config.ts";
import type { Notes } from "../schema/notes.ts";
import { type Size, stageOf } from "../schema/stage.ts";

/** The narrowest stage, in the page's pixels, whose title row has room for the tip beside the scene's title. */
const ROOM_ON_STAGE = 800;
/** The tip's least distance from the stage's top, in the page's pixels: under the made-with mark, which a small stage's margin does not hold. */
const UNDER_MARK = 30;
/** Between the tip and a project's logo in its corner, in stage pixels. */
const LOGO_GAP = 24;

const percent = (part: number, whole: number): string => `${((100 * part) / whole).toFixed(2)}%`;

/**
 * The corner the tip takes on the stage: the empty end of the scene title's
 * row, beside a logo that is there. None where the title is not at the top,
 * as boxes are drawn there, or fills the row, as a vertical video's does.
 */
const cornerOf = ({ output, captions }: Config, stage: Size, logo: boolean) => {
  if (output.format === "vertical" || captions.place === "bottom") return undefined;
  const safe = safeArea(output.format);
  const right = logo
    ? stage.width - logoBox(output.format, "top-right").x + LOGO_GAP
    : stage.width - safe.x - safe.width;
  return {
    top: `max(${percent(safe.y, stage.height)}, ${UNDER_MARK}px)`,
    right: percent(right, stage.width),
  };
};

/**
 * Tells a reader that boxes open: from the first time the page rests on a
 * beat until they open a part, and only where some box has a note to read.
 * It is remembered for this visit only, as a page opened from a file has
 * nowhere sure to keep it.
 */
export const partTip = (
  tip: HTMLElement,
  {
    main,
    viewport,
    config,
    notes,
  }: {
    readonly main: HTMLElement;
    readonly viewport: HTMLElement;
    readonly config: Config;
    readonly notes: Notes | undefined;
  },
) => {
  const words = tip.querySelector("span");
  if (words)
    words.textContent = `${matchMedia("(hover: none)").matches ? "Tap" : "Click"} a box for details`;
  const corner = cornerOf(
    config,
    stageOf(config.output.format),
    config.logo?.corner === "top-right" && logoShowsOn(config.logo.show, "frames"),
  );
  if (corner) Object.assign(tip.style, corner);
  let wanted = Object.keys(notes?.nodes ?? {}).length > 0;
  const show = (shown: boolean) => {
    tip.hidden = !shown;
    main.classList.toggle("with-tip", shown);
  };
  return {
    /** What is on screen: a card has no boxes, so the tip waits there, keeping its place. */
    at: ({ resting, beat }: { readonly resting: boolean; readonly beat: boolean }) => {
      if (!wanted) return;
      if (tip.hidden && resting && beat) show(true);
      tip.classList.toggle("waiting", !beat);
    },
    /** Puts it on a stage `width` wide, or under one too small for it. */
    fit: (width: number) => {
      const on = corner !== undefined && width >= ROOM_ON_STAGE;
      if (on === (tip.parentElement === viewport)) return;
      if (on) viewport.append(tip);
      else viewport.after(tip);
    },
    /** The reader opened a part: they know. */
    done: () => {
      wanted = false;
      show(false);
    },
  };
};
