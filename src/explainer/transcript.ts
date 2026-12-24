// The transcript: every step's words, to read and to step by. It opens where
// there is room for it, and the player keeps its size (decision 119).

import type { TranscriptLine } from "../share/explainer.ts";
import { NARROW_STAGE, pixels } from "./room.ts";
import { scrollWithin } from "./widgets.ts";

/** The least height the row under the player reads well in. */
const ROW = 190;

type Place = "under" | "beside" | "over";

/** The transcript's list: a button a step, under its scene's title where a scene starts. */
const listOf = (
  list: HTMLOListElement,
  lines: readonly TranscriptLine[],
  jump: (to: number) => void,
): HTMLButtonElement[] =>
  lines.map((line, i) => {
    const item = document.createElement("li");
    if (line.scene) {
      const heading = document.createElement("h3");
      heading.textContent = line.scene;
      item.append(heading);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = line.caption;
    if (line.say) {
      const say = document.createElement("span");
      say.className = "say";
      say.textContent = line.say;
      button.append(say);
    }
    button.addEventListener("click", () => jump(i));
    item.append(button);
    list.append(item);
    return button;
  });

/**
 * The transcript as a panel of the player's. Under it, it is one row, left
 * to right as the progress bar runs, and stepping keeps the step's words in
 * the middle. Where a window has no height left for that, it is a list
 * beside the player, or over the stage's edge, ending above the spoken line.
 * `grows` says the page around the player takes what height it needs, as an
 * article or a chat does: there it is always under.
 */
export const transcriptPanel = (
  panel: HTMLElement,
  {
    player,
    viewport,
    subtitle,
    toggle,
    lines,
    jump,
    grows,
  }: {
    readonly player: HTMLElement;
    readonly viewport: HTMLElement;
    readonly subtitle: HTMLElement;
    readonly toggle: HTMLButtonElement;
    readonly lines: readonly TranscriptLine[];
    readonly jump: (to: number) => void;
    readonly grows: () => boolean;
  },
) => {
  const list = panel.querySelector("ol");
  const close = panel.querySelector<HTMLButtonElement>(".close-transcript");
  if (!list || !close) throw new Error("missing the transcript's list");
  const items = listOf(list, lines, jump);
  let here = 0;

  /** The player's height without the panels under it. */
  const ownHeight = (top: number) =>
    Math.max(
      ...[...player.children]
        .filter((child) => child.tagName !== "ASIDE")
        .map((child) => child.getBoundingClientRect().bottom - top),
    );

  const reveal = (smooth: boolean) => {
    const item = items[here];
    const step = item?.parentElement;
    if (panel.hidden || !item || !step) return;
    if (panel.dataset.place !== "under") {
      scrollWithin(panel, item);
      return;
    }
    const still = !smooth || matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({
      left: step.offsetLeft - (list.clientWidth - step.offsetWidth) / 2,
      behavior: still ? "instant" : "smooth",
    });
  };

  const place = () => {
    if (panel.hidden) {
      player.style.removeProperty("--make-room");
      return;
    }
    const { top, width } = player.getBoundingClientRect();
    const stage = viewport.getBoundingClientRect();
    // Measured with the stage: placing the panel can move them both.
    const aboveLine = subtitle.getBoundingClientRect().top - stage.top;
    const height = ownHeight(top);
    const padding = player.parentElement ? 2 * pixels(player.parentElement, "padding-top") : 0;
    const gap = pixels(panel, "--panel-gap");
    const beside = pixels(panel, "--list-width") + pixels(panel, "--list-gap");
    const spare = window.innerWidth - padding - width;
    const at: Place =
      grows() || window.innerHeight - padding - height - gap >= ROW
        ? "under"
        : spare >= beside
          ? "beside"
          : stage.width < NARROW_STAGE
            ? "under"
            : "over";
    panel.dataset.place = at;
    // Beside a player in the middle, the two share the window's width: the player moves over, at its size.
    player.style.setProperty(
      "--make-room",
      at === "beside" ? `${Math.max(0, 2 * beside - spare)}px` : "0px",
    );
    const tallest = {
      under: "",
      beside: `${height}px`,
      over: `${aboveLine - 2 * gap}px`,
    };
    panel.style.maxHeight = tallest[at];
    reveal(false);
  };

  const show = (open: boolean) => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    place();
    if (open) {
      close.focus({ preventScroll: true });
      panel.scrollIntoView({ block: "nearest" });
    } else toggle.focus();
  };
  return {
    show,
    place,
    /** What it covers where the details could be: nothing while it is under the player. */
    covers: (): DOMRect | undefined =>
      panel.hidden || panel.dataset.place === "under" ? undefined : panel.getBoundingClientRect(),
    /** Marks the step on screen, and keeps it in view. */
    follow: (step: number) => {
      items.forEach((item, i) => {
        if (i === step) item.setAttribute("aria-current", "step");
        else item.removeAttribute("aria-current");
      });
      if (step === here) return;
      here = step;
      reveal(true);
    },
    close,
  };
};
