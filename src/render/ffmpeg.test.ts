import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { encodeArgs } from "./encode.ts";
import { pipeFrames } from "./ffmpeg.ts";
import { FPS } from "./frames.ts";

const hasFfmpeg = ["ffmpeg", "ffprobe"].every((tool) => spawnSync(tool, ["-version"]).status === 0);

describe.skipIf(!hasFfmpeg)("pipeFrames (ffmpeg)", () => {
  const out = mkdtempSync(join(tmpdir(), "explain-it-ffmpeg-"));
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  /** A small solid PNG; the size is even, as H.264 needs. Made in a hook, so a skipped suite never runs ffmpeg. */
  let frame: Buffer;
  beforeAll(() => {
    frame = execFileSync("ffmpeg", [
      ...["-loglevel", "error", "-f", "lavfi", "-i", "color=c=teal:s=64x64"],
      ...["-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"],
    ]);
  });
  const args = (file: string) =>
    encodeArgs({ fps: FPS, resolution: "1080p", format: "landscape", out: file });

  it("encodes the frames it is fed", async () => {
    const video = join(out, "ok.mp4");
    await pipeFrames(args(video), async (write) => {
      for (let i = 0; i < 10; i++) await write(frame);
    });
    expect(existsSync(video)).toBe(true);
  });

  it("encodes H.264 in High profile, with B-frames and a keyframe every 2 s (decisions 072, 082)", async () => {
    const video = join(out, "youtube.mp4");
    await pipeFrames(args(video), async (write) => {
      for (let i = 0; i < 5 * FPS; i++) await write(frame);
    });
    const probe = (entries: string) =>
      execFileSync("ffprobe", [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        ...entries.split(" "),
        video,
      ])
        .toString()
        .trim();
    // High profile, and two B-frames in a row at most (ffprobe's has_b_frames).
    expect(probe("-show_entries stream=profile,has_b_frames -of csv=p=0")).toBe("High,2");
    // Level 4.1 at most, which every phone and TV that plays 1080p decodes.
    expect(Number(probe("-show_entries stream=level -of csv=p=0"))).toBeLessThanOrEqual(41);
    // JSON, not lines: ffprobe 5.1, in the Docker image, prints an empty line after the first frame.
    const { frames } = JSON.parse(probe("-show_entries frame=pict_type -of json")) as {
      frames: { pict_type: string }[];
    };
    const types = frames.map((f) => f.pict_type);
    expect(types).toContain("B");
    // A keyframe at least every 2 s, so a player seeks quickly, and no more, so the file stays
    // small. Only the gaps between keyframes count: ffmpeg builds differ by a frame in where
    // the clip ends after the last one.
    const keyframes = types.flatMap((t, i) => (t === "I" ? [i] : []));
    const gaps = keyframes.slice(1).map((at, i) => at - (keyframes[i] ?? 0));
    expect(keyframes.length).toBeGreaterThan(1);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(2 * FPS);
    expect(Math.min(...gaps)).toBeGreaterThan(FPS);
  });

  it("fails with the feed's error and leaves no video when feeding fails part way", async () => {
    const video = join(out, "partial.mp4");
    await expect(
      pipeFrames(args(video), async (write) => {
        for (let i = 0; i < 300; i++) await write(frame);
        // Give ffmpeg time to start writing the file, as it has deep into a real render.
        await new Promise((resolve) => setTimeout(resolve, 500));
        throw new Error("page crashed at frame 300");
      }),
    ).rejects.toThrow("page crashed at frame 300");
    expect(existsSync(video)).toBe(false);
  });

  it("reports ffmpeg's own error when ffmpeg stops reading", async () => {
    const video = join(out, "bad.mp4");
    await expect(
      pipeFrames([...args(video).slice(0, -1), "-c:v", "no-such-codec", video], async (write) => {
        // Far more than the pipe holds, so writes fail once ffmpeg has quit.
        for (let i = 0; i < 5000; i++) await write(frame);
      }),
    ).rejects.toThrow(/ffmpeg exited with \d+:[\s\S]*no-such-codec/);
  });
});
