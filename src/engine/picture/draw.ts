import type { Player } from "../player.ts";
import { htmlPicture, shadowStyle } from "./boxes.ts";
import { colourOf } from "./colour.ts";
import { motionSheet } from "./keyframes.ts";
import { newDefs } from "./markup.ts";
import type { Pen } from "./pen.ts";
import { sampleStage } from "./sample.ts";
import { STRIP, stripPicture } from "./strip.ts";
import { ruler } from "./text.ts";
import { escaped, newWriter } from "./writing.ts";

/** Which part of the video the picture plays, in seconds. */
export type PictureClip = {
  readonly start: number;
  readonly end: number;
  /** The moment the still shows, and a viewer that plays no animation. */
  readonly rest: number;
  /** How many frames a second the engine is sampled at. */
  readonly fps: number;
  /** How long the last frame holds before the clip starts again. */
  readonly hold: number;
  /** What the picture is called, for screen readers. */
  readonly title: string;
  /** What the button in the strip says, when a click on the picture opens something. */
  readonly button?: string;
};

/**
 * The picture in the parts its file is put together from, so that nothing is
 * ever searched for in a project's own words. The font's rules go after
 * `open`; a still leaves out `motion`.
 */
export type Picture = {
  readonly open: string;
  readonly motion: string;
  readonly rest: string;
  /** Every character it writes, to cut the font down to. */
  readonly characters: string;
};

/** The font's name inside the file, where its rules are written (see `Picture`). */
export const PICTURE_FONT = "F";

/**
 * Draws a clip as an SVG that plays by itself, with no script and nothing
 * from outside (decision 113): the engine is posed at every frame, and what
 * moved becomes keyframes. Anything it cannot draw or animate stops it with
 * an error, so an effect new to the engine is never left out in silence.
 */
export const drawPicture = (frame: HTMLElement, player: Player, clip: PictureClip): Picture => {
  const { start, end, rest, fps, hold } = clip;
  const count = Math.round((end - start) * fps) + 1;
  const times = Array.from({ length: count }, (_, i) => Math.min(end, start + i / fps));
  const writer = newWriter();
  const defs = newDefs();
  const sheet = motionSheet({ fps, seconds: end - start + hold });
  const samples = sampleStage(frame, player.seek, times);
  const restFrame = Math.min(count - 1, Math.max(0, Math.round((rest - start) * fps)));

  // Everything is measured at rest, with the page's own transforms off: the picture has them as its animation.
  player.seek(times[restFrame] ?? start);
  const still = document.createElement("style");
  still.textContent = ".frame :is(div, p, h1, span, img) { transform: none !important; }";
  document.head.append(still);
  try {
    const stage = frame.getBoundingClientRect();
    const pen: Pen = {
      sheet,
      defs,
      writer,
      samples,
      rest: restFrame,
      states: times.map(player.stateAt),
      edges: player.edges,
      gradients: new Map(),
      stage,
    };
    const { width, height } = stage;
    const token = (name: string) => tokenOf(frame, name);
    const text = token("--text");
    const family = getComputedStyle(frame.querySelector(".stage") ?? frame).fontFamily;
    const drawn = [...frame.children].map((child) => htmlPicture(child, pen)).join("");
    const strip = stripPicture(
      { width, height },
      { surface: token("--surface"), text, muted: token("--muted") },
      writer,
      (words, size, weight) => ruler(`${weight} ${size}px ${family}`).measureText(words).width,
      clip.button,
    );
    const whole = height + STRIP.height;
    return {
      open: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${whole}" width="${width}" height="${whole}" font-family="${PICTURE_FONT},system-ui,sans-serif" role="img"><title>${escaped(clip.title)}</title><style>`,
      motion: sheet.css(),
      rest: `${shadowStyle(text)}</style><defs>${defs.markup()}</defs><rect width="${width}" height="${height}" fill="${token("--bg")}"/>${drawn}${strip}</svg>`,
      characters: writer.characters(),
    };
  } finally {
    still.remove();
  }
};

/** One of the theme's colours (see theme.ts), as the page has it. */
const tokenOf = (frame: HTMLElement, name: string): string => {
  const probe = document.createElement("i");
  probe.style.color = `var(${name})`;
  // Beside the stage, not on it: the stage's own elements stay as they are.
  (frame.parentElement ?? document.body).append(probe);
  const { hex } = colourOf(getComputedStyle(probe).color);
  probe.remove();
  return hex;
};
