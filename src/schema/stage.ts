/**
 * The frame a video is drawn in, by its format (SPEC, Output format; decision
 * 063): a landscape 16:9 video, or a vertical 9:16 one for YouTube Shorts and
 * other phone feeds. Every size, margin and caption width that depends on the
 * frame is here, so the engine, the renderer and the checks agree.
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

/**
 * SPEC, Checks: the safe area's margins, each a share of the frame's side.
 * A vertical video keeps clear of what YouTube Shorts lays over it: the
 * channel bar at the top, the title, description and sound below, and the
 * buttons down the right (decision 063).
 */
export const SAFE_INSETS: Readonly<
  Record<
    Format,
    {
      readonly top: number;
      readonly right: number;
      readonly bottom: number;
      readonly left: number;
    }
  >
> = {
  landscape: { top: 0.05, right: 0.05, bottom: 0.05, left: 0.05 },
  vertical: { top: 0.11, right: 0.12, bottom: 0.21, left: 0.06 },
};

/**
 * Characters on one narration caption line: the usual subtitle limit at
 * landscape, fewer in the narrower vertical band with its larger type. Cues
 * are split so that two such lines hold each one.
 */
export const CAPTION_LINE_CHARS: Readonly<Record<Format, number>> = {
  landscape: 42,
  vertical: 28,
};

/**
 * The camera that follows each beat in a vertical video (decision 064): it
 * moves in on what the beat is about, so a scene too wide for the frame is
 * still seen close up.
 */
export const FOLLOW = {
  /** The most it zooms in on a beat, from the scene fitted whole. */
  maxZoom: 3,
  /** The most pixels per grid unit it shows, so two boxes never fill the frame. */
  maxScale: 120,
  /** The share of the content area's width and height a beat's subjects fill, leaving a margin round them. */
  fill: { width: 0.94, height: 0.9 },
  /** How long it takes to move from one beat's shot to the next, in seconds. */
  move: 0.8,
  /** How far, in pixels, the scene fades in from the content area's top, under the words. */
  fade: 48,
  /** How far, in pixels, it fades out to the frame's bottom, under what Shorts lays over it. */
  tail: 240,
} as const;
