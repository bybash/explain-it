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

/**
 * Characters on one narration caption line: the usual subtitle limit at
 * landscape, fewer in the narrower vertical band with its larger type
 * (decision 068). Cues are split so that two such lines hold each one.
 */
export const CAPTION_LINE_CHARS: Readonly<Record<Format, number>> = {
  landscape: 42,
  vertical: 28,
};
