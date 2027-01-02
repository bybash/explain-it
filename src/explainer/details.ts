// Where a part's details are on the page (decision 119): at the box they are
// about, over the stage, or under the player where the stage has no room.
// The choice is `detailsSpot`'s; this file measures the page for it.

import type { Rect } from "../engine/overlays/regions.ts";
import { detailsSpot, type Spot } from "../share/details-spot.ts";
import { NARROW_STAGE, pixels } from "./room.ts";

/** The stage's width under which the details are smaller. */
const COMPACT_STAGE = 1000;
/** What a narrow stage needs free on each side for the details to use the window beside it. */
const BESIDE = 330;

/** Words and marks drawn over a scene, which the details never cover, and what they cover last. */
const TAKEN = ".overlay, .logo-layer .logo, .made-with";
const BOXES = ".scene-layer .node";
const LABELS = ".scene-layer .edge-label";

const onScreen = (el: Element): boolean => el.checkVisibility({ opacityProperty: true });

export const detailsPanel = (
  panel: HTMLElement,
  {
    player,
    viewport,
    transcript,
    subtitle,
    grows,
  }: {
    readonly player: HTMLElement;
    readonly viewport: HTMLElement;
    readonly transcript: { readonly covers: () => DOMRect | undefined };
    /** The spoken line's text, as wide as its words. */
    readonly subtitle: HTMLElement;
    readonly grows: () => boolean;
  },
) => {
  let spot: Spot | undefined;
  /** Where the box was when the details were last placed. */
  let boxWas: Rect | undefined;
  /** Whether they have been shown since they were opened: then a playing scene may hide them, never put them under the player. */
  let placed = false;

  /** The stage, or the window's width at a stage too narrow in a wide window, as a vertical video's is. */
  const areaOf = (stage: DOMRect): DOMRect | undefined => {
    if (stage.width >= NARROW_STAGE) return stage;
    if (grows() || window.innerWidth - stage.width < 2 * BESIDE) return undefined;
    return new DOMRect(0, stage.y, window.innerWidth, stage.height);
  };

  const under = () => {
    spot = undefined;
    panel.dataset.place = "under";
    panel.classList.remove("away");
    Object.assign(panel.style, { left: "", top: "" });
  };

  /** Out of sight while its box is: a reader's keys go to the player meanwhile. */
  const away = () => {
    const root = panel.getRootNode() as Document | ShadowRoot;
    if (panel.contains(root.activeElement)) viewport.focus({ preventScroll: true });
    panel.classList.add("away");
  };

  const forget = () => {
    spot = undefined;
    boxWas = undefined;
    placed = false;
    panel.classList.remove("away");
  };

  return {
    /** Another part is opened: where the last one's were says nothing of where these go. */
    forget,
    /** A signature in them was opened: they may go where they fit now, even while a step plays. */
    resized: () => {
      if (panel.dataset.place !== "box") return;
      boxWas = undefined;
      placed = false;
    },
    /**
     * Puts the open details by `part`, the element on screen of what they are
     * about, if it is there. `kept` are the overlays shown past their time, by id.
     */
    place: (part: Element | undefined, playing: boolean, kept: ReadonlySet<string>) => {
      if (panel.hidden) {
        forget();
        return;
      }
      if (part) panel.style.setProperty("--cat", getComputedStyle(part).getPropertyValue("--cat"));
      if (!areaOf(viewport.getBoundingClientRect())) return under();
      if (!part) {
        if (panel.dataset.place === "box") away();
        return;
      }
      // Under the player while a step plays, they stay: coming back would move the page.
      if (playing && placed && panel.dataset.place === "under") return;
      // All measured with the details at the box: under the player they are as wide as that, and a page in its window's middle moves as they leave.
      panel.dataset.place = "box";
      const stage = viewport.getBoundingClientRect();
      const area = areaOf(stage) ?? stage;
      panel.classList.toggle("compact", stage.width < COMPACT_STAGE);
      const origin = player.getBoundingClientRect();
      const rect = ({ x, y, width, height }: DOMRect): Rect => ({
        x: x - origin.x,
        y: y - origin.y,
        width,
        height,
      });
      const isKept = (el: Element) =>
        el instanceof HTMLElement && kept.has(el.dataset.overlay ?? "");
      const seen = (selector: string, which: (el: Element) => boolean = () => true) =>
        [...viewport.querySelectorAll(selector)]
          .filter((el) => !part.contains(el) && onScreen(el) && which(el))
          .map((el) => rect(el.getBoundingClientRect()));
      const words = subtitle.textContent ? [rect(subtitle.getBoundingClientRect())] : [];
      const list = transcript.covers();
      const box = rect(part.getBoundingClientRect());
      const panning =
        playing && boxWas !== undefined && Math.hypot(box.x - boxWas.x, box.y - boxWas.y) > 0.5;
      boxWas = box;
      const was = spot;
      const depth = pixels(panel, "--depth");
      spot = detailsSpot(
        {
          area: rect(area),
          size: { width: panel.offsetWidth + depth, height: panel.offsetHeight + depth },
          box,
          taken: [...seen(TAKEN, (el) => !isKept(el)), ...words, ...(list ? [rect(list)] : [])],
          kept: seen(TAKEN, isKept),
          boxes: seen(BOXES),
          labels: seen(LABELS),
        },
        spot,
      );
      // A panning box is not chased: once their spot is taken the details wait, unseen, until it stands still.
      const held = was !== undefined && spot?.x === was.x && spot.y === was.y;
      if (panning && !held && (was || panel.classList.contains("away"))) {
        spot = undefined;
        away();
      } else if (spot) {
        panel.classList.remove("away");
        Object.assign(panel.style, { left: `${spot.x}px`, top: `${spot.y}px` });
      } else if (playing && placed) away();
      else under();
      placed = true;
    },
  };
};
