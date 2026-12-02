import type { Resolution } from "../schema/config.ts";
import { EXPLAINER_LIMITS } from "../schema/explainer.ts";
import { GIF_LIMITS } from "../schema/render.ts";
import { type Format, type Size, stageOf } from "../schema/stage.ts";

/** Each resolution's shorter side, in pixels. The stage is always captured at 1080p and scaled down. */
const SHORT_SIDES: Readonly<Record<Resolution, number>> = { "1080p": 1080, "720p": 720 };

/** The output frame's size: the format's stage, scaled so its shorter side is the resolution's. */
export const outputSize = (resolution: Resolution, format: Format): Size => {
  const stage = stageOf(format);
  const scale = SHORT_SIDES[resolution] / Math.min(stage.width, stage.height);
  return { width: Math.round(stage.width * scale), height: Math.round(stage.height * scale) };
};

/** Scales a 1080p capture to `resolution`, or nothing at 1080p. */
const scaleTo = (resolution: Resolution, format: Format): string[] => {
  const { width, height } = outputSize(resolution, format);
  return resolution === "1080p" ? [] : ["-vf", `scale=${width}:${height}:flags=lanczos`];
};

/**
 * H.264 as YouTube asks for it: High profile, two B-frames, and a closed GOP
 * of half the frame rate, which keeps seeking quick in every player.
 */
const h264 = (fps: number): string[] => [
  ...["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p"],
  ...["-profile:v", "high", "-bf", "2", "-g", String(Math.round(fps / 2)), "-flags", "+cgop"],
];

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
