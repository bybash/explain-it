// The pieces of the player's page that need nothing of its state: the
// subtitle's place and size, the transcript's list, the made-with mark, the
// keys, and what an ask button sends (decision 060).
import { LOGO_NAME } from "../engine/brand/logo.ts";
import { madeWith } from "../engine/brand/mark.ts";
import { LINE_HEIGHT } from "../engine/overlays/regions.ts";
import type { Player } from "../engine/player.ts";
import { MADE_WITH } from "../schema/config.ts";
import type { Notes } from "../schema/notes.ts";
import type { Move, Playback, TranscriptLine } from "../share/explainer.ts";
import type { AskHook } from "./parts.ts";

/**
 * The made-with mark in the stage's top-right corner (12.2, decisions 090 and
 * 115): a link a reader can follow, where the video can only name it.
 * It yields that corner to a project's own logo.
 */
export const markLink = (yields: boolean): HTMLAnchorElement => {
  const link = document.createElement("a");
  link.className = yields ? "made-with yields" : "made-with";
  for (const part of madeWith()) {
    if (typeof part !== "string") {
      link.append(part);
      continue;
    }
    const words = document.createElement("span");
    words.className = "words";
    words.textContent = part;
    link.append(words);
  }
  // Said in full where a small stage shows the logo alone.
  link.setAttribute("aria-label", `${MADE_WITH.words} ${LOGO_NAME}`);
  link.href = MADE_WITH.url;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
};

/**
 * Puts the subtitle where the player says, in stage pixels: its layer is the
 * stage's size and scales with it, so the text keeps the video's proportions.
 */
export const placeSubtitle = (
  line: HTMLElement,
  { box, fontSize }: Player["subtitle"],
  stage: { readonly width: number; readonly height: number },
): void => {
  const layer = line.parentElement;
  if (layer) Object.assign(layer.style, { width: `${stage.width}px`, height: `${stage.height}px` });
  Object.assign(line.style, {
    left: `${box.x}px`,
    top: `${box.y}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    fontSize: `${fontSize}px`,
    lineHeight: String(LINE_HEIGHT),
  });
};

/**
 * At rest the page can show several cues together. Keep the largest font
 * that lets the entire line stay inside its reserved stage box.
 */
export const fitSubtitle = (text: HTMLElement, fontSize: number): void => {
  const line = text.parentElement;
  if (!line || line.clientHeight === 0) return;
  const fits = () => text.offsetHeight <= line.clientHeight && text.scrollWidth <= line.clientWidth;
  line.style.fontSize = `${fontSize}px`;
  if (fits()) return;
  let low = 1;
  let high = fontSize;
  while (high - low > 1) {
    const size = (low + high) / 2;
    line.style.fontSize = `${size}px`;
    if (fits()) low = size;
    else high = size;
  }
  line.style.fontSize = `${low}px`;
};

/** Scrolls `box` the least that shows all of `item`, as `scrollIntoView` would, but nothing around it. */
export const scrollWithin = (box: HTMLElement, item: HTMLElement): void => {
  const outer = box.getBoundingClientRect();
  const inner = item.getBoundingClientRect();
  if (inner.top < outer.top) box.scrollTop -= outer.top - inner.top;
  else if (inner.bottom > outer.bottom) box.scrollTop += inner.bottom - outer.bottom;
};

/** What each key does: the arrows step, Space plays and pauses. */
export const KEYS: Readonly<Record<string, (state: Playback) => Move>> = {
  ArrowRight: () => ({ type: "next" }),
  ArrowLeft: () => ({ type: "prev" }),
  " ": (state) => ({ type: state.playing ? "pause" : "play" }),
};

/** The transcript's list: a button a step, under its scene's title where a scene starts. */
export const transcript = (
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

/** What a press of an ask button sends the host (decision 095). */
const ASK_MESSAGE = "explain-it:ask";

/**
 * The host's question buttons, when the page's data offers them (decision
 * 095): a press tells the frame's host by a message, and a page that holds
 * the player by an event, which part it is about, if any. The page itself
 * asks nothing: with no `ask` in its data, it shows no button.
 */
export const askHook = (offer: { readonly label: string } | undefined): AskHook | undefined =>
  offer && {
    label: offer.label,
    ask: (part) => {
      const detail = { type: ASK_MESSAGE, ...(part ? { part } : {}) };
      window.dispatchEvent(new CustomEvent(ASK_MESSAGE, { detail }));
      if (window.parent !== window) window.parent.postMessage(detail, "*");
    },
  };

/** The notes a block can carry: what the parts are and their links, not a step's notes on them. */
export const blockNotes = (notes: Notes | undefined): { notes?: Notes } => {
  if (!notes) return {};
  const { beats: _, ...parts } = notes;
  return parts.nodes || parts.edges || parts.links ? { notes: parts } : {};
};
