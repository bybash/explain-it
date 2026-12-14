import { type Config, drawnCaptions, type Logo, listsSteps } from "../../schema/config.ts";
import { type Format, SAFE_INSETS, type Size, stageOf } from "../../schema/stage.ts";

/** An axis-aligned box in stage pixels. */
export type Rect = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

/** Where each overlay band sits on the stage, and the area left for the scene. */
export type StageRegions = {
  /** The whole frame, as the video's format sizes it (decision 067). */
  readonly stage: Size;
  /** The frame minus the safe margins; nothing is drawn outside it. */
  readonly safe: Rect;
  readonly title: Rect;
  /** Missing when step captions are off, or listed (`list`). */
  readonly step?: Rect;
  /** The beat list's column down the left, when the captions are listed (decision 048). */
  readonly list?: Rect;
  /** Missing when narration captions are off. */
  readonly narration?: Rect;
  /** The bar that shows how far through the video it is: a vertical video's, at the top (decision 070). */
  readonly progress?: Rect;
  /** The lines the step band holds, and the step caption shows at most. */
  readonly stepLines: number;
  /** Where the scene title and the step captions are: at the top, or in the bottom-left corner (decision 049). */
  readonly place: Config["captions"]["place"];
  /** What is left for nodes, edges and callouts. */
  readonly content: Rect;
  /** Font sizes in pixels, which the bands were measured for. */
  readonly fonts: { readonly title: number; readonly step: number; readonly narration: number };
};

type CaptionSize = Config["captions"]["size"];

/**
 * Font sizes in pixels per format and caption size. A vertical video is
 * watched on a phone, held at arm's length: its captions are larger, and its
 * lines shorter (decision 068).
 */
const CAPTION_FONT: Readonly<
  Record<Format, Record<CaptionSize, { readonly step: number; readonly narration: number }>>
> = {
  landscape: {
    S: { step: 30, narration: 26 },
    M: { step: 36, narration: 30 },
    L: { step: 44, narration: 36 },
  },
  vertical: {
    S: { step: 48, narration: 42 },
    M: { step: 58, narration: 48 },
    L: { step: 66, narration: 54 },
  },
};

const TITLE_FONT: Readonly<Record<Format, number>> = { landscape: 22, vertical: 32 };
export const LINE_HEIGHT = 1.3;
/** Narration shows at most this many lines at once; longer lines are split into cues (beats/cues.ts). */
export const NARRATION_LINES = 2;
/**
 * Characters on one narration caption line, by format: the usual subtitle
 * limit at landscape, fewer in the narrower vertical band with its larger
 * type (`CAPTION_FONT`; decision 068). Cues are split so two lines hold each.
 */
export const CAPTION_LINE_CHARS: Readonly<Record<Format, number>> = {
  landscape: 42,
  vertical: 28,
};
/** The most lines a step caption takes: at the top, and in the bottom-left corner, which is narrower (decision 049). */
export const STEP_LINES = { top: 2, bottom: 3, column: 3 } as const;
/** The lines the corner keeps for a step caption, however short: its look stays the same from beat to beat. */
const CORNER_MIN_LINES = 2;
/** How much of the safe area's width the bottom-left corner's title and step caption take. */
const CORNER_SHARE = 0.42;
/** How much of the safe area's width the beat list takes, when the captions are listed. */
const LIST_SHARE = 0.3;
/** Space between bands, and between a band and the content. */
const GAP = 24;
/** The title chip's padding above and below its text. */
const TITLE_PADDING = 10;

/** The logo is fitted inside this box at 1080p, keeping its aspect ratio (SPEC, Logo). */
export const LOGO_SIZE = { width: 200, height: 64 } as const;
/** The logo alone as the closing card is fitted inside this box, in the middle (SPEC, Logo). */
export const MIDDLE_LOGO_SIZE = { width: 480, height: 160 } as const;

/**
 * The stage less the format's margins (SPEC, Checks): nothing is drawn
 * outside it. Its edges fall on whole pixels, so a band laid out against one
 * is never measured a fraction of a pixel past it.
 */
export const safeArea = (format: Format): Rect => {
  const stage = stageOf(format);
  const inset = SAFE_INSETS[format];
  const x = Math.round(stage.width * inset.left);
  const y = Math.round(stage.height * inset.top);
  return {
    x,
    y,
    width: Math.round(stage.width * (1 - inset.right)) - x,
    height: Math.round(stage.height * (1 - inset.bottom)) - y,
  };
};

const lines = (font: number, count: number): number => Math.ceil(font * LINE_HEIGHT * count);

/**
 * Where the interactive page shows a step's narration on the stage (12.8):
 * in the narration band when the stage keeps one; else two lines under the
 * safe area, where a vertical stage has room (the band Shorts covers in a
 * video); else, in a landscape stage whose margin is too small, resting on
 * the safe area's bottom edge, over the scene.
 */
export const subtitleBox = (regions: StageRegions, format: Format): Rect => {
  if (regions.narration) return regions.narration;
  const safe = safeArea(format);
  const height = lines(regions.fonts.narration, NARRATION_LINES);
  const safeBottom = safe.y + safe.height;
  const below = stageOf(format).height - safeBottom >= height;
  return { x: safe.x, y: below ? safeBottom : safeBottom - height, width: safe.width, height };
};

/** Where the logo sits: its box in a right-hand corner of the safe area. */
export const logoBox = (
  format: Format,
  corner: Logo["corner"],
  align: Logo["align"] = "corner",
): Rect => {
  const safe = safeArea(format);
  const lift = logoLift(format, corner, align);
  return {
    x: safe.x + safe.width - LOGO_SIZE.width,
    y: (corner === "top-right" ? safe.y : safe.y + safe.height - LOGO_SIZE.height) - lift,
    ...LOGO_SIZE,
  };
};

/**
 * How far a progress-aligned top-right logo rises into a vertical video's top
 * margin, so its centre meets the progress bar. Zero for every other placement.
 */
export const logoLift = (format: Format, corner: Logo["corner"], align: Logo["align"]): number =>
  align === "progress" && format === "vertical" && corner === "top-right"
    ? (LOGO_SIZE.height - PROGRESS_HEIGHT) / 2
    : 0;

/**
 * The stage's layout: the scene title at the top left, the step caption under
 * it, the narration caption along the bottom, and the content between them.
 * A caption that is turned off takes no space. A logo on every frame, in
 * `logoOnEveryFrame`'s corner, keeps the bands beside it and the content clear.
 * Each band lies in `format`'s safe area (decision 067); a vertical video
 * stacks them in its column (decision 070).
 */
export const stageRegions = (
  format: Format,
  captions: Config["captions"],
  logoOnEveryFrame?: Logo["corner"],
  /** How many lines the longest step caption needs at the band's width, as the page measures it. */
  stepLines = 1,
  logoAlign: Logo["align"] = "corner",
): StageRegions => {
  const regions = LAYOUTS[format](drawnCaptions(captions, format), stepLines);
  return logoOnEveryFrame
    ? clearOf(regions, logoBox(format, logoOnEveryFrame, logoAlign))
    : regions;
};

/** Each format's layout of the bands, from the captions as it draws them and the step lines needed. */
const LAYOUTS: Readonly<
  Record<Format, (captions: Config["captions"], stepLines: number) => StageRegions>
> = {
  landscape: (captions, stepLines) =>
    captions.place === "bottom"
      ? bottomLeft(
          "landscape",
          captions,
          Math.min(STEP_LINES.bottom, Math.max(CORNER_MIN_LINES, stepLines)),
        )
      : atTop("landscape", captions, Math.min(STEP_LINES.top, Math.max(1, stepLines))),
  vertical: (captions, stepLines) =>
    column(captions, Math.min(STEP_LINES.column, Math.max(1, stepLines))),
};

/** The title and the step caption at the top, the content under them (the default). */
const atTop = (format: Format, captions: Config["captions"], stepLines: number): StageRegions => {
  const safe = safeArea(format);
  const font = CAPTION_FONT[format][captions.size];
  const band = (y: number, height: number): Rect => ({ x: safe.x, y, width: safe.width, height });

  const title = band(safe.y, lines(TITLE_FONT[format], 1) + 2 * TITLE_PADDING);
  let top = title.y + title.height;
  const listed = listsSteps(captions);
  const step =
    captions.step && !listed ? band(top + GAP / 2, lines(font.step, stepLines)) : undefined;
  if (step) top = step.y + step.height;

  const narration = narrationBand(captions, safe, font.narration);
  const bottom = narration ? narration.y - GAP : safe.y + safe.height;

  const contentTop = top + GAP;
  const width = safe.width * LIST_SHARE;
  const list = listed
    ? { x: safe.x, y: contentTop, width, height: bottom - contentTop }
    : undefined;
  const content = band(contentTop, bottom - contentTop);
  return {
    stage: stageOf(format),
    safe,
    title,
    ...(step ? { step } : {}),
    ...(list ? { list } : {}),
    ...(narration ? { narration } : {}),
    place: "top",
    stepLines,
    content: list ? rightOf(content, list) : content,
    fonts: { title: TITLE_FONT[format], ...font },
  };
};

/**
 * The title and the step caption in the bottom-left corner, above the
 * narration (decision 049): the scene is framed in the whole height, and a
 * diamond-shaped layout usually leaves that corner empty; the checks say
 * when it does not. The step caption may take two lines; the beat list, when
 * on, rises above the title.
 */
const bottomLeft = (
  format: Format,
  captions: Config["captions"],
  stepLines: number,
): StageRegions => {
  const safe = safeArea(format);
  const font = CAPTION_FONT[format][captions.size];
  const narration = narrationBand(captions, safe, font.narration);
  const bottom = narration ? narration.y - GAP : safe.y + safe.height;
  const corner = safe.width * CORNER_SHARE;
  const listed = listsSteps(captions);

  const stepHeight = lines(font.step, stepLines);
  const step =
    captions.step && !listed
      ? { x: safe.x, y: bottom - stepHeight, width: corner, height: stepHeight }
      : undefined;
  const titleHeight = lines(TITLE_FONT[format], 1) + 2 * TITLE_PADDING;
  const title = {
    x: safe.x,
    y: (step ? step.y - GAP / 2 : bottom) - titleHeight,
    width: corner,
    height: titleHeight,
  };
  const list = listed
    ? { x: safe.x, y: safe.y, width: safe.width * LIST_SHARE, height: title.y - GAP - safe.y }
    : undefined;
  const content = { x: safe.x, y: safe.y, width: safe.width, height: bottom - safe.y };
  return {
    stage: stageOf(format),
    safe,
    title,
    ...(step ? { step } : {}),
    ...(list ? { list } : {}),
    ...(narration ? { narration } : {}),
    place: "bottom",
    stepLines,
    content: list ? rightOf(content, list) : content,
    fonts: { title: TITLE_FONT[format], ...font },
  };
};

/** How tall the progress bar is, in a vertical video (decision 070). */
const PROGRESS_HEIGHT = 12;

/**
 * A vertical video's layout (decision 070): the words at the top, in reading
 * order (the progress bar, as stories show it, the scene title, the step
 * caption as a headline, the narration under it), and the scene under them
 * in all the safe area's height that is left. The scene is drawn on past
 * that, to the frame's foot, under what Shorts lays over it there (see the
 * shot); no word is drawn there.
 */
const column = (captions: Config["captions"], stepLines: number): StageRegions => {
  const safe = safeArea("vertical");
  const font = CAPTION_FONT.vertical[captions.size];
  let y = safe.y;
  const band = (height: number): Rect => {
    const rect = { x: safe.x, y, width: safe.width, height };
    y += height;
    return rect;
  };
  const progress = band(PROGRESS_HEIGHT);
  y += GAP;
  const title = band(lines(TITLE_FONT.vertical, 1) + 2 * TITLE_PADDING);
  if (captions.step) y += GAP / 2;
  const step = captions.step ? band(lines(font.step, stepLines)) : undefined;
  if (captions.narration) y += GAP / 2;
  const narration = captions.narration ? band(lines(font.narration, NARRATION_LINES)) : undefined;
  y += GAP;
  const content = band(safe.y + safe.height - y);
  return {
    stage: stageOf("vertical"),
    safe,
    title,
    ...(step ? { step } : {}),
    ...(narration ? { narration } : {}),
    progress,
    place: "top",
    stepLines,
    content,
    fonts: { title: TITLE_FONT.vertical, ...font },
  };
};

/** The narration's band along the bottom of the safe area, when it is on. */
const narrationBand = (
  captions: Config["captions"],
  safe: Rect,
  font: number,
): Rect | undefined => {
  const height = lines(font, NARRATION_LINES);
  return captions.narration
    ? { x: safe.x, y: safe.y + safe.height - height, width: safe.width, height }
    : undefined;
};

/** The content to the right of the beat list's column. */
const rightOf = (content: Rect, list: Rect): Rect => ({
  ...content,
  x: list.x + list.width + GAP,
  width: content.width - list.width - GAP,
});

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * Keeps the regions clear of the logo's box (the beat list, down the left,
 * never meets it). The title and step caption read
 * from the left, so they lose their right end; the narration is centred, so
 * it loses both ends and stays centred. The content gives up the rows the
 * logo is in.
 */
const clearOf = (regions: StageRegions, logo: Rect): StageRegions => {
  const cut = GAP + logo.width;
  const shortened = (rect: Rect | undefined) =>
    rect && overlaps(rect, logo) ? { ...rect, width: rect.width - cut } : rect;
  const centred = (rect: Rect | undefined) =>
    rect && overlaps(rect, logo) ? { ...rect, x: rect.x + cut, width: rect.width - 2 * cut } : rect;
  const { content } = regions;
  const below = logo.y + logo.height + GAP;
  const clearContent = !overlaps(content, logo)
    ? content
    : logo.y <= content.y
      ? { ...content, y: below, height: content.y + content.height - below }
      : { ...content, height: logo.y - GAP - content.y };
  const step = shortened(regions.step);
  const narration = centred(regions.narration);
  const progress = shortened(regions.progress);
  return {
    ...regions,
    title: shortened(regions.title) ?? regions.title,
    ...(step ? { step } : {}),
    ...(narration ? { narration } : {}),
    ...(progress ? { progress } : {}),
    content: clearContent,
  };
};
