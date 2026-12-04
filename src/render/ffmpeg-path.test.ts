import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FFMPEG_TARGETS, ffmpegPackage, findFfmpeg } from "./ffmpeg-path.ts";

const installed =
  (...packages: string[]) =>
  (name: string) =>
    packages.includes(name) ? `/app/node_modules/${name}/bin/ffmpeg` : undefined;

describe("which ffmpeg runs", () => {
  it("is the one FFMPEG names, when set", () => {
    expect(
      findFfmpeg({
        env: { FFMPEG: "/opt/ffmpeg" },
        platform: "darwin",
        arch: "arm64",
        bundled: installed("@bybash/explain-it-ffmpeg-darwin-arm64"),
      }),
    ).toBe("/opt/ffmpeg");
  });

  it("is the one bundled for this machine, when it is installed", () => {
    expect(
      findFfmpeg({
        env: {},
        platform: "linux",
        arch: "x64",
        bundled: installed("@bybash/explain-it-ffmpeg-linux-x64"),
      }),
    ).toBe("/app/node_modules/@bybash/explain-it-ffmpeg-linux-x64/bin/ffmpeg");
  });

  it("is ffmpeg on the PATH otherwise: none bundled, or none for this machine", () => {
    expect(findFfmpeg({ env: {}, platform: "linux", arch: "x64", bundled: installed() })).toBe(
      "ffmpeg",
    );
    expect(
      findFfmpeg({
        env: { FFMPEG: "" },
        platform: "win32",
        arch: "x64",
        bundled: installed("@bybash/explain-it-ffmpeg-win32-x64"),
      }),
    ).toBe("ffmpeg");
  });

  it("is built for macOS and Linux, on Intel and Arm", () => {
    expect(FFMPEG_TARGETS).toEqual(["darwin-arm64", "darwin-x64", "linux-arm64", "linux-x64"]);
    expect(ffmpegPackage("darwin-arm64")).toBe("@bybash/explain-it-ffmpeg-darwin-arm64");
  });

  // The Docker image has no .github folder; the repository's own runs check it.
  const ciFile = new URL("../../.github/workflows/ffmpeg.yml", import.meta.url);
  it.skipIf(!existsSync(ciFile))("is built and tested in CI for each of those machines", () => {
    const workflow = readFileSync(ciFile, "utf8");
    const listed = (job: string) => {
      const part = workflow.slice(workflow.indexOf(`  ${job}:`));
      const matrix = part.slice(0, part.indexOf("steps:"));
      return [...matrix.matchAll(/target: ([\w-]+),/g)].map((m) => m[1]).sort();
    };
    expect(listed("build")).toEqual([...FFMPEG_TARGETS]);
    expect(listed("test")).toEqual([...FFMPEG_TARGETS]);
  });
});
