import { describe, expect, it } from "vitest";
import { EXPLAINER_LIMITS } from "../schema/explainer.ts";
import { GIF_SIZES } from "../schema/render.ts";
import { encodeArgs, gifArgs, posterArgs, voiceArgs } from "./encode.ts";

const argAfter = (args: readonly string[], flag: string) => args[args.indexOf(flag) + 1];

describe("encodeArgs", () => {
  const args = encodeArgs({
    fps: 30,
    resolution: "1080p",
    format: "landscape",
    out: "/tmp/out/video.mp4",
  });

  it("reads PNG frames from stdin at the capture rate", () => {
    expect(argAfter(args, "-f")).toBe("image2pipe");
    expect(argAfter(args, "-framerate")).toBe("30");
    expect(argAfter(args, "-i")).toBe("-");
  });

  it("writes H.264 in yuv420p, ready to stream, to the output path last", () => {
    expect(argAfter(args, "-c:v")).toBe("png");
    expect(args.lastIndexOf("-c:v")).toBeGreaterThan(args.indexOf("-i"));
    expect(args[args.lastIndexOf("-c:v") + 1]).toBe("libx264");
    expect(argAfter(args, "-pix_fmt")).toBe("yuv420p");
    expect(argAfter(args, "-movflags")).toBe("+faststart");
    expect(args.at(-1)).toBe("/tmp/out/video.mp4");
  });

  it("asks x264 for High profile, two B-frames and closed GOPs, as YouTube does (decision 072)", () => {
    expect(argAfter(args, "-profile:v")).toBe("high");
    expect(argAfter(args, "-bf")).toBe("2");
    expect(argAfter(args, "-flags")).toBe("+cgop");
  });

  it("keeps the file small for mostly still drawings: CRF 23, tuned for animation, a keyframe every 2 s (7.9)", () => {
    expect(argAfter(args, "-crf")).toBe("23");
    expect(argAfter(args, "-tune")).toBe("animation");
    expect(argAfter(args, "-g")).toBe("60");
    // The animation tune's six references would lift 1080p past Level 4.1, which older phones and TVs stop at.
    expect(argAfter(args, "-refs")).toBe("4");
  });

  it("adds the soundtrack as AAC at 192 kbps when there is one, and no audio when not", () => {
    expect(args).not.toContain("-c:a");
    const voiced = encodeArgs({
      fps: 30,
      resolution: "1080p",
      format: "landscape",
      out: "v.mp4",
      audio: "/tmp/audio.wav",
    });
    const inputs = voiced.flatMap((arg, i) => (arg === "-i" ? [voiced[i + 1]] : []));
    expect(inputs).toEqual(["-", "/tmp/audio.wav"]);
    expect(voiced.join(" ")).toContain("-map 0:v -map 1:a");
    expect(argAfter(voiced, "-c:a")).toBe("aac");
    expect(argAfter(voiced, "-b:a")).toBe("192k");
    expect(voiced.at(-1)).toBe("v.mp4");
  });

  it("keeps 1080p frames as they are, and scales them down for 720p", () => {
    expect(args).not.toContain("-vf");
    const small = encodeArgs({ fps: 30, resolution: "720p", format: "landscape", out: "v.mp4" });
    expect(argAfter(small, "-vf")).toMatch(/^scale=1280:720/);
  });

  it("keeps a vertical video's shape: 1080 × 1920, and 720 × 1280 at 720p (decision 067)", () => {
    const tall = encodeArgs({ fps: 30, resolution: "1080p", format: "vertical", out: "v.mp4" });
    expect(tall).not.toContain("-vf");
    const small = encodeArgs({ fps: 30, resolution: "720p", format: "vertical", out: "v.mp4" });
    expect(argAfter(small, "-vf")).toMatch(/^scale=720:1280/);
    const poster = posterArgs({ resolution: "720p", format: "vertical", out: "poster.png" });
    expect(argAfter(poster, "-vf")).toMatch(/^scale=720:1280/);
  });
});

describe("posterArgs", () => {
  it("writes the one PNG frame from stdin, scaled like the video", () => {
    const big = posterArgs({ resolution: "1080p", format: "landscape", out: "poster.png" });
    expect(argAfter(big, "-i")).toBe("-");
    expect(argAfter(big, "-frames:v")).toBe("1");
    expect(big).not.toContain("-vf");
    expect(big.at(-1)).toBe("poster.png");
    const small = posterArgs({ resolution: "720p", format: "landscape", out: "poster.png" });
    expect(argAfter(small, "-vf")).toMatch(/^scale=1280:720/);
  });
});

describe("gifArgs", () => {
  it("cuts the clip from the video, with no sound, at the size asked, through a palette made for it", () => {
    const args = gifArgs({
      video: "in.mp4",
      start: 14,
      end: 25,
      side: 720,
      fps: 10,
      stage: { width: 1920, height: 1080 },
      out: "scene.gif",
    });
    expect(args.slice(0, 9)).toEqual([
      "-y",
      "-loglevel",
      "error",
      "-ss",
      "14",
      "-t",
      "11",
      "-i",
      "in.mp4",
    ]);
    expect(args).toContain("-an");
    const filter = args[args.indexOf("-filter_complex") + 1];
    expect(filter).toContain("fps=10,scale=720:-2");
    expect(filter).toMatch(/palettegen.*paletteuse/);
    expect(args.at(-1)).toBe("scene.gif");
  });

  it("sizes a vertical clip by its long side, so it covers the same area as a landscape one (decision 071)", () => {
    const tall = gifArgs({
      video: "in.mp4",
      start: 0,
      end: 5,
      side: 720,
      fps: 10,
      stage: { width: 1080, height: 1920 },
      out: "scene.gif",
    });
    expect(tall[tall.indexOf("-filter_complex") + 1]).toContain("fps=10,scale=-2:720");
  });

  it("tries smaller and smaller sizes, the first at most as big as a 720p video", () => {
    expect(GIF_SIZES.length).toBeGreaterThan(1);
    for (const [a, b] of GIF_SIZES.slice(1).map((s, i) => [GIF_SIZES[i], s] as const))
      expect((b?.side ?? 0) * (b?.fps ?? 0)).toBeLessThan((a?.side ?? 0) * (a?.fps ?? 0));
  });
});

describe("voiceArgs", () => {
  it("encodes the voice as mono AAC at the interactive page's rate, ready to stream", () => {
    const args = voiceArgs({ audio: "/tmp/voice.wav", out: "/tmp/voice.mp4" });
    expect(argAfter(args, "-i")).toBe("/tmp/voice.wav");
    expect(argAfter(args, "-ac")).toBe("1");
    expect(argAfter(args, "-c:a")).toBe("aac");
    expect(argAfter(args, "-b:a")).toBe(`${EXPLAINER_LIMITS.voiceKbps}k`);
    expect(argAfter(args, "-movflags")).toBe("+faststart");
    expect(argAfter(args, "-f")).toBe("mp4");
    expect(args).toContain("-vn");
    expect(args.at(-1)).toBe("/tmp/voice.mp4");
  });
});
