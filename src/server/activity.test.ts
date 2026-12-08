import { describe, expect, it } from "vitest";
import type { RenderJob } from "../schema/render.ts";
import { oneLine, renderLines, stamped } from "./activity.ts";

const job = (over: Partial<RenderJob>): RenderJob => ({
  id: "j1",
  slug: "oauth",
  state: "queued",
  request: { slug: "oauth" },
  createdAt: "2026-12-07T10:00:00.000Z",
  ...over,
});
const folder = (slug: string, stamp: string) => `~/explain-it/${slug}/out/${stamp}`;

/** The lines a job's changes come to, one change after another. */
const run = (...jobs: RenderJob[]) => jobs.flatMap((j, i) => renderLines(jobs[i - 1], j, folder));

describe("renderLines", () => {
  it("says when a render is queued, starts, moves to each step, and is done, with its folder", () => {
    expect(
      run(
        job({ state: "queued" }),
        job({ state: "running" }),
        job({ state: "running", step: { step: "voice", spoken: 0, total: 9 } }),
        job({ state: "running", step: { step: "voice", spoken: 4, total: 9 } }),
        job({ state: "running", step: { step: "mix" } }),
        job({ state: "running", step: { step: "frames" } }),
        job({ state: "running", step: { step: "finishing" }, stamp: "2026-12-07T10-00-00.000Z" }),
        job({ state: "done", stamp: "2026-12-07T10-00-00.000Z" }),
      ),
    ).toEqual([
      "oauth: render queued",
      "oauth: render started",
      "oauth: making the voice (9 lines)",
      "oauth: mixing the sound",
      "oauth: drawing the frames",
      "oauth: encoding the files",
      "oauth: render done: ~/explain-it/oauth/out/2026-12-07T10-00-00.000Z",
    ]);
  });

  it("says how far the frames are, a quarter at a time, not on every frame", () => {
    const at = (percent: number) =>
      job({
        state: "running",
        step: { step: "frames" },
        progress: { theme: "light", done: percent, total: 100, themeIndex: 0, themes: 1, percent },
      });
    expect(run(at(1), at(10), at(26), at(30), at(51), at(99))).toEqual([
      "oauth: render started",
      "oauth: drawing the frames",
      "oauth: 25% of the frames",
      "oauth: 50% of the frames",
      "oauth: 75% of the frames",
    ]);
  });

  it("says why a render failed, and that one was cancelled", () => {
    expect(
      run(job({ state: "running" }), job({ state: "failed", error: "ffmpeg stopped" })),
    ).toEqual(["oauth: render started", "oauth: render failed: ffmpeg stopped"]);
    expect(renderLines(job({ state: "running" }), job({ state: "cancelled" }), folder)).toEqual([
      "oauth: render cancelled",
    ]);
  });
});

describe("stamped", () => {
  it("puts the time of day before a line", () => {
    expect(stamped(new Date(2026, 11, 7, 9, 5, 3), "oauth: render queued")).toBe(
      "09:05:03 oauth: render queued",
    );
  });
});

describe("oneLine", () => {
  it("keeps a line to one line of plain text, whatever a client or an error put in it", () => {
    expect(oneLine("evil\n10:00:00 oauth: render done")).toBe("evil 10:00:00 oauth: render done");
    expect(oneLine("\u001b[2Jcleared\u0007")).toBe("[2Jcleared");
    expect(oneLine(`a${"b".repeat(400)}`)).toHaveLength(300);
  });

  it("keeps only the first line of a long error", () => {
    expect(
      renderLines(
        undefined,
        job({ state: "failed", error: "ffmpeg stopped\nat frame 9\n…" }),
        folder,
      ),
    ).toEqual(["oauth: render failed: ffmpeg stopped"]);
  });
});
