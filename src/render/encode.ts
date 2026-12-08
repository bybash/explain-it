import { EXPLAINER_LIMITS } from "../schema/explainer.ts";
import { GIF_LIMITS } from "../schema/render.ts";
import { type Format, outputSize, type Resolution, type Size, stageOf } from "../schema/stage.ts";

/** Scales the captured stage to `resolution`, keeping the format's shape, or nothing at the stage's own size. */
const scaleTo = (resolution: Resolution, format: Format): string[] => {
  const { width, height } = outputSize(resolution, format);
  return width === stageOf(format).width ? [] : ["-vf", `scale=${width}:${height}:flags=lanczos`];
};

/** The video's quality: x264's constant rate factor, measured in decision 082. */
const CRF = 23;
/**
 * Reference frames: the animation tune's six would lift 1080p to Level 5.0;
 * four keep it at Level 4.0, which every phone and TV that plays 1080p
 * decodes.
 */
const REFS = 4;
/** A keyframe every this many seconds: seeking stays quick, and keyframes no longer fill the file. */
const KEYFRAME_SECONDS = 2;

/**
 * H.264 in High profile with two B-frames and closed GOPs, as YouTube
 * recommends for uploads (decision 072), tuned for animation's flat colour
 * and sharp edges; a keyframe every 2 s, not YouTube's half second, which
 * doubled the size (decision 082). The same for both formats.
 */
const h264 = (fps: number): string[] => [
  ...["-c:v", "libx264", "-preset", "medium", "-crf", String(CRF), "-tune", "animation"],
  ...["-pix_fmt", "yuv420p", "-profile:v", "high", "-bf", "2", "-refs", String(REFS)],
  ...["-g", String(Math.round(fps * KEYFRAME_SECONDS)), "-flags", "+cgop"],
];

/** ffmpeg's `scale` for a frame whose longer side is `side`: the other follows, to an even size. */
const longSide = (side: number, stage: Size): string =>
  stage.width >= stage.height ? `${side}:-2` : `-2:${side}`;

/**
 * ffmpeg arguments that read PNG frames from stdin at `fps` and write an
 * H.264 MP4 to `out`, scaled to `resolution`, playable while it downloads,
 * with the soundtrack when there is one.
 */

export const encodeArgs = ({
  fps,
  resolution,
  format,
  out,
  audio,
}: {
  readonly fps: number;
  readonly resolution: Resolution;
  readonly format: Format;
  readonly out: string;
  /** The mastered soundtrack (`audio.wav`), muxed in as AAC; without it the video is silent. */
  readonly audio?: string;
}): string[] => {
  const scale = scaleTo(resolution, format);
  return [
    ["-y", "-loglevel", "error"],
    ["-f", "image2pipe", "-framerate", String(fps), "-c:v", "png", "-i", "-"],
    audio ? ["-i", audio, "-map", "0:v", "-map", "1:a"] : [],
    scale,
    h264(fps),
    audio ? ["-c:a", "aac", "-b:a", "192k"] : [],
    ["-r", String(fps), "-movflags", "+faststart", out],
  ].flat();
};

/**
 * ffmpeg arguments that encode the voice-only mix for the interactive page:
 * mono AAC at `EXPLAINER_LIMITS.voiceKbps`, ready to play while it loads.
 */
export const voiceArgs = ({ audio, out }: { readonly audio: string; readonly out: string }) => [
  ...["-y", "-loglevel", "error", "-i", audio, "-vn", "-ac", "1"],
  ...["-c:a", "aac", "-b:a", `${EXPLAINER_LIMITS.voiceKbps}k`, "-movflags", "+faststart"],
  // Named, not guessed from the file: the image's ffmpeg carries the mp4 muxer only (decision 055).
  ...["-f", "mp4", out],
];

/** ffmpeg arguments that read one PNG frame from stdin and write it to `out`, scaled like the video. */
export const posterArgs = ({
  resolution,
  format,
  out,
}: {
  readonly resolution: Resolution;
  readonly format: Format;
  readonly out: string;
}): string[] => [
  ...["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "png", "-i", "-"],
  ...scaleTo(resolution, format),
  ...["-frames:v", "1", out],
];

/**
 * ffmpeg arguments that cut `start` to `end` of the captioned video into a
 * GIF at `width` and `fps`, with no sound: a palette is made for the clip
 * first, so its colours stay true, and only the parts that change are
 * redrawn from frame to frame, which keeps the file small.
 */
export const gifArgs = ({
  video,
  start,
  end,
  side,
  fps,
  stage,
  out,
}: {
  readonly video: string;
  readonly start: number;
  readonly end: number;
  /** The GIF's longer side, in pixels; the other keeps the frame's shape. */
  readonly side: number;
  readonly fps: number;
  /** The video's frame, whose shape the GIF keeps. */
  readonly stage: Size;
  readonly out: string;
}): string[] => [
  ...["-y", "-loglevel", "error", "-ss", String(start), "-t", String(end - start), "-i", video],
  "-an",
  "-filter_complex",
  `fps=${fps},scale=${longSide(side, stage)}:flags=lanczos,split[a][b];[a]palettegen=max_colors=${GIF_LIMITS.colours}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
  ...["-loop", "0", out],
];
