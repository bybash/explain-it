import type { Gate } from "../schema/project.ts";
import type { RenderJob, RenderStep } from "../schema/render.ts";

/**
 * What the app says in its terminal (6.15): a line for each thing that
 * happens, so whoever started it with `npx` or Docker sees it working.
 */
export type Log = (line: string) => void;

/** How often the frames' progress is said: a quarter at a time. */
const FRAMES_EVERY = 25;

const STEPS: Readonly<Record<RenderStep["step"], (step: RenderStep) => string>> = {
  voice: (step) =>
    step.step === "voice" ? `making the voice (${step.total} lines)` : "making the voice",
  mix: () => "mixing the sound",
  frames: () => "drawing the frames",
  finishing: () => "encoding the files",
};

const quarter = (job: RenderJob | undefined) =>
  job?.step?.step === "frames"
    ? Math.floor((job.progress?.percent ?? 0) / FRAMES_EVERY) * FRAMES_EVERY
    : 0;

/**
 * The lines a render job's change comes to, from `before` (none for a new
 * job) to `job`: once per state and per step, and the frames a quarter at a
 * time, not on every frame. `folder` names where a finished render is.
 */
export const renderLines = (
  before: RenderJob | undefined,
  job: RenderJob,
  folder: (slug: string, stamp: string) => string,
): readonly string[] => {
  const say = (what: string) => `${job.slug}: ${what}`;
  const lines: string[] = [];
  if (job.state !== before?.state) {
    if (job.state === "queued") lines.push(say("render queued"));
    if (job.state === "running") lines.push(say("render started"));
    if (job.state === "done")
      lines.push(say(`render done${job.stamp ? `: ${folder(job.slug, job.stamp)}` : ""}`));
    if (job.state === "failed")
      lines.push(say(`render failed: ${(job.error ?? "no reason given").split("\n")[0]}`));
    if (job.state === "cancelled") lines.push(say("render cancelled"));
  }
  if (job.state === "running" && job.step && job.step.step !== before?.step?.step)
    lines.push(say(STEPS[job.step.step](job.step)));
  const reached = quarter(job);
  if (job.state === "running" && reached > 0 && reached < 100 && reached > quarter(before))
    lines.push(say(`${reached}% of the frames`));
  return lines;
};

const twoDigits = (n: number) => String(n).padStart(2, "0");

/** A line with the time of day before it, as a terminal log reads. */
export const stamped = (at: Date, line: string): string =>
  `${twoDigits(at.getHours())}:${twoDigits(at.getMinutes())}:${twoDigits(at.getSeconds())} ${line}`;

/** The line for a gate approved, and where that left the project. */
export const gateLine = (slug: string, approved: Gate, reached: Gate): string =>
  `${slug}: ${approved} approved, now at ${reached}`;

/** The longest line said: a path or a reason, not a dump. */
const MAX_LINE = 300;

/**
 * A line as the terminal shows it: one line of plain text. Control
 * characters, which a client's name or an error could carry to fake a line
 * or rewrite the screen, become spaces or go; a long line is cut.
 */
export const oneLine = (text: string): string =>
  text
    .replace(/[\r\n\t]+/g, " ")
    // biome-ignore lint/suspicious/noControlCharactersInRegex: removing them is the point.
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, "")
    .slice(0, MAX_LINE);
