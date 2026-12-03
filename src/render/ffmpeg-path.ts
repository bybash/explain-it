import { createRequire } from "node:module";
import { dirname, join } from "node:path";

/**
 * The machines explAIn-it's own ffmpeg is built for, as `<platform>-<arch>`
 * in Node's names (decision 064). Elsewhere, ffmpeg comes from the PATH.
 */
export const FFMPEG_TARGETS = ["darwin-arm64", "darwin-x64", "linux-arm64", "linux-x64"] as const;
export type FfmpegTarget = (typeof FFMPEG_TARGETS)[number];

/**
 * The npm package that carries the ffmpeg built for `target`, under the
 * maintainer's npm scope: `@explain-it` was taken (decision 064).
 */
export const ffmpegPackage = (target: FfmpegTarget): string =>
  `@bybash/explain-it-ffmpeg-${target}`;

/** Where an ffmpeg package keeps the program, inside its folder. */
export const FFMPEG_IN_PACKAGE = "bin/ffmpeg";

const isTarget = (target: string): target is FfmpegTarget =>
  (FFMPEG_TARGETS as readonly string[]).includes(target);

/**
 * The ffmpeg to run: the one `FFMPEG` names, when set; else the one built for
 * this machine, when its package is installed (`bundled` says where it is);
 * else `ffmpeg` on the PATH.
 */
export const findFfmpeg = ({
  env,
  platform,
  arch,
  bundled,
}: {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly platform: string;
  readonly arch: string;
  readonly bundled: (pkg: string) => string | undefined;
}): string => {
  if (env.FFMPEG) return env.FFMPEG;
  const target = `${platform}-${arch}`;
  return (isTarget(target) ? bundled(ffmpegPackage(target)) : undefined) ?? "ffmpeg";
};

const require = createRequire(import.meta.url);

/** The installed package's program, or undefined when the package is not installed. */
const installed = (pkg: string): string | undefined => {
  try {
    return join(dirname(require.resolve(`${pkg}/package.json`)), FFMPEG_IN_PACKAGE);
  } catch {
    return undefined;
  }
};

/**
 * The ffmpeg every part of the app runs (see `findFfmpeg`), found once when
 * the app starts: a later change to `FFMPEG` takes a restart. A package that
 * is installed but broken is not passed over for the PATH's; running it fails
 * and says its path.
 */
export const FFMPEG = findFfmpeg({
  env: process.env,
  platform: process.platform,
  arch: process.arch,
  bundled: installed,
});
