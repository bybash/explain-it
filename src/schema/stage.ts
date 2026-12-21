/**
 * The frame a video is drawn in, by its format (SPEC, Output format; decision
 * 067): a landscape 16:9 video, or a vertical 9:16 one for YouTube Shorts and
 * other phone feeds. Every size that depends on the frame is here, so the
 * engine, the renderer and the checks agree.
 */
export const FORMATS = ["landscape", "vertical"] as const;
export type Format = (typeof FORMATS)[number];

export type Size = { readonly width: number; readonly height: number };

/** The stage, in pixels: every frame is drawn at this size and scaled down for 720p. */
export const STAGES: Readonly<Record<Format, Size>> = {
  landscape: { width: 1920, height: 1080 },
  vertical: { width: 1080, height: 1920 },
};

/** The stage a format draws on. */
export const stageOf = (format: Format): Size => STAGES[format];

/** The output resolutions, named by the frame's shorter side. */
export const RESOLUTIONS = ["1080p", "720p"] as const;
export type Resolution = (typeof RESOLUTIONS)[number];

/** Each resolution's shorter side, in pixels: the stage is captured at 1080 and scaled down. */
const SHORT_SIDE: Readonly<Record<Resolution, number>> = { "1080p": 1080, "720p": 720 };

/** The output frame's size: the format's stage, scaled so its shorter side is the resolution's. */
export const outputSize = (resolution: Resolution, format: Format): Size => {
  const stage = stageOf(format);
  const scale = SHORT_SIDE[resolution] / Math.min(stage.width, stage.height);
  return { width: Math.round(stage.width * scale), height: Math.round(stage.height * scale) };
};

/** A margin on each side, as a share of the frame's side along it. */
export type Insets = {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
};

/**
 * SPEC, Checks: the safe area's margins. A vertical video keeps clear of what
 * YouTube Shorts lays over it: the channel bar at the top, the title,
 * description and sound below, and the buttons down the right (decision 067).
 */
export const SAFE_INSETS: Readonly<Record<Format, Insets>> = {
  landscape: { top: 0.05, right: 0.05, bottom: 0.05, left: 0.05 },
  vertical: { top: 0.11, right: 0.12, bottom: 0.21, left: 0.06 },
};

/** Landscape follows unless the author switches it off. Vertical always follows. */
export const DEFAULT_FOLLOW = true;
/** Whether the format requires following even with an explicit opt-out. */
export const FOLLOWS: Readonly<Record<Format, boolean>> = { landscape: false, vertical: true };

/** Whether a video's camera follows the beats: always in a vertical one, by default in landscape (decision 106). */
export const follows = (format: Format, follow: boolean | undefined): boolean =>
  FOLLOWS[format] || (follow ?? DEFAULT_FOLLOW);

/** The camera that follows the beats (decision 069). */
export const FOLLOW = {
  /** How long it takes to move from one beat's shot to the next, in seconds. */
  move: 0.8,
  /** How far, in pixels, the scene fades in from the content area's edges, under the words. */
  fade: 48,
  /** How far, in pixels, a vertical frame's scene fades out to its foot, under what Shorts lays over it (decision 070). */
  tail: 240,
} as const;

/** How close the camera goes, by format: a 16:9 frame already shows a scene at a readable size, so it goes less close and leaves more round a beat (decision 087). */
export type ShotLimits = {
  /** The most it zooms in on a beat, from the scene fitted whole. */
  readonly maxZoom: number;
  /** The most pixels per grid unit it shows, so two boxes never fill the frame. */
  readonly maxScale: number;
  /** The share of the content area's width and height a beat's subjects fill, leaving a margin round them. */
  readonly fill: { readonly width: number; readonly height: number };
  /** How far round a beat's nodes a flow's label still counts as by them, and is framed with them, as a share of their box's size. */
  readonly near: number;
};

/** Preserve the original vertical follow framing when the author set a camera. */
export const MANUAL_VERTICAL: ShotLimits = {
  maxZoom: 3,
  maxScale: 120,
  fill: { width: 0.94, height: 0.9 },
  near: 0.5,
};

export const SHOT_LIMITS: Readonly<Record<Format, ShotLimits>> = {
  vertical: { maxZoom: 3.2, maxScale: 134, fill: { width: 0.98, height: 0.95 }, near: 0.5 },
  landscape: { maxZoom: 1.32, maxScale: 112, fill: { width: 0.76, height: 0.82 }, near: 1 },
};

/** The type and widths of the cards and callouts, in pixels. */
export type CardSizes = {
  readonly calloutWidth: number;
  readonly cardBodyWidth: number;
  readonly cardTitleSize: number;
  readonly cardHeadlineSize: number;
  readonly cardDescriptionWidth: number;
  readonly cardDescriptionSize: number;
  readonly cardLinkWidth: number;
  readonly cardLinkSize: number;
  readonly cardWhereSize: number;
  readonly cardCreditSize: number;
};

/**
 * The cards' and callouts' sizes by format: a vertical video is 1080 px wide
 * and watched on a phone, so its callouts and cards are narrower and its
 * cards' type larger (decision 070). The player sets them on the page as CSS
 * properties (`--card-title-size` and so on), which `stage.css` reads.
 */
export const CARD_SIZES: Readonly<Record<Format, CardSizes>> = {
  landscape: {
    calloutWidth: 340,
    cardBodyWidth: 1400,
    cardTitleSize: 64,
    cardHeadlineSize: 60,
    cardDescriptionWidth: 1100,
    cardDescriptionSize: 32,
    cardLinkWidth: 760,
    cardLinkSize: 30,
    cardWhereSize: 30,
    cardCreditSize: 24,
  },
  vertical: {
    calloutWidth: 300,
    cardBodyWidth: 860,
    cardTitleSize: 76,
    cardHeadlineSize: 68,
    cardDescriptionWidth: 820,
    cardDescriptionSize: 40,
    cardLinkWidth: 820,
    cardLinkSize: 40,
    cardWhereSize: 38,
    cardCreditSize: 30,
  },
};

/**
 * The lines a card's title and description wrap to at most, by format: the
 * vertical column is narrower, so they take one more (decision 070). The
 * player sets it on the page as `--card-lines`.
 */
export const CARD_LINES: Readonly<Record<Format, number>> = { landscape: 3, vertical: 4 };

/**
 * Whether the end card shows a QR code beside its link, by format: a
 * vertical video is watched on the phone a QR code would be read with, so it
 * shows the link alone (decision 070).
 */
export const END_CARD_QR: Readonly<Record<Format, boolean>> = { landscape: true, vertical: false };
