import { STAGE } from "../schema/checks.ts";
import type { Resolution } from "../schema/config.ts";
import { EXPLAINER_LIMITS } from "../schema/explainer.ts";
import { GIF_LIMITS } from "../schema/render.ts";

/** Output frame sizes. The stage is always captured at 1080p and scaled down. */
export const RESOLUTION_SIZES: Readonly<
  Record<Resolution, { readonly width: number; readonly height: number }>
> = {
  "1080p": STAGE,
  "720p": { width: 1280, height: 720 },
};

/** Scales a 1080p capture to `resolution`, or nothing at 1080p. */
const scaleTo = (resolution: Resolution): string[] => {
  const { width, height } = RESOLUTION_SIZES[resolution];
  return resolution === "1080p" ? [] : ["-vf", `scale=${width}:${height}:flags=lanczos`];
};

/**
 * ffmpeg arguments that read PNG frames from stdin at `fps` and write an
 * H.264 MP4 to `out`, scaled to `resolution`, playable while it downloads,
 * with the soundtrack when there is one.
 */

export const encodeArgs = ({
  fps,
  resolution,
  out,
  audio,
}: {
  readonly fps: number;
  readonly resolution: Resolution;
  readonly out: string;
  /** The mastered soundtrack (`audio.wav`), muxed in as AAC; without it the video is silent. */
  readonly audio?: string;
}): string[] => {
  const scale = scaleTo(resolution);
  return [
    ["-y", "-loglevel", "error"],
    ["-f", "image2pipe", "-framerate", String(fps), "-c:v", "png", "-i", "-"],
    audio ? ["-i", audio, "-map", "0:v", "-map", "1:a"] : [],
    scale,
    ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p"],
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
  out,
}: {
  readonly resolution: Resolution;
  readonly out: string;
}): string[] => [
  ...["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "png", "-i", "-"],
  ...scaleTo(resolution),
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
  width,
  fps,
  out,
}: {
  readonly video: string;
  readonly start: number;
  readonly end: number;
  readonly width: number;
  readonly fps: number;
  readonly out: string;
}): string[] => [
  ...["-y", "-loglevel", "error", "-ss", String(start), "-t", String(end - start), "-i", video],
  "-an",
  "-filter_complex",
  `fps=${fps},scale=${width}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=${GIF_LIMITS.colours}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
  ...["-loop", "0", out],
];
