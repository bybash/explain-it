import type { PlannedOverlay } from "../engine/beats/build.ts";
import { fadeOutStart, type Held, OVERLAY_TIMING } from "../engine/overlays/tweens.ts";
import type { Playback, Step } from "./explainer.ts";

/** What a step at rest keeps: its caption, and its last callout with those it shared the screen with. */
const keptBy = (overlays: readonly PlannedOverlay[], step: Step): readonly PlannedOverlay[] => {
  const own = overlays.filter((o) => o.at >= step.start && o.at < step.end);
  const callouts = own.filter((o) => o.kind === "callout");
  const last = Math.max(...callouts.map((o) => o.at));
  // One gone before the last came up may have had the same spot, so it does not come back.
  return [...own.filter((o) => o.kind === "step"), ...callouts.filter((o) => o.until > last)];
};

/**
 * What the page keeps on screen that the video has faded out by a step's end
 * (decision 126). A video goes on; a page rests there, to be read. A step
 * the page rests on, or plays to rest on, keeps its caption and its callouts;
 * they fade as the page plays on from it (`left`, where that rest was).
 * Playing on through a step, or paused inside one, everything is as in the video.
 */
export const heldAt = (
  overlays: readonly PlannedOverlay[],
  steps: readonly Step[],
  { t, playing, until }: Playback,
  left?: number,
): readonly Held[] => {
  const ending = (at: number) => steps.find((s) => s.kind === "beat" && s.end === at);
  // The last step is where any play stops, however far it was asked to go.
  const step = ending(playing ? Math.min(until, steps.at(-1)?.end ?? until) : t);
  const kept = step
    ? keptBy(overlays, step)
        .filter((o) => t >= fadeOutStart(o))
        .map(({ id }) => ({ id, opacity: 1 }))
    : [];
  const before = left === undefined || !playing ? undefined : ending(left);
  const gone = before ? (t - before.end) / OVERLAY_TIMING.exit : 1;
  if (!before || gone < 0 || gone >= 1) return kept;
  return [...kept, ...keptBy(overlays, before).map(({ id }) => ({ id, opacity: 1 - gone }))];
};
