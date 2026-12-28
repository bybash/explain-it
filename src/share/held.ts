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

/** What is past its time in the video at `t` and shown whole: what the step the page rests on, or is to rest on, keeps. */
const keptAt = (
  overlays: readonly PlannedOverlay[],
  steps: readonly Step[],
  { t, until }: Playback,
): readonly PlannedOverlay[] => {
  // The last step is where any play stops, however far it was asked to go.
  const rest = Math.min(until, steps.at(-1)?.end ?? until);
  const step = steps.find((s) => s.kind === "beat" && s.end === rest);
  return step ? keptBy(overlays, step).filter((o) => t >= fadeOutStart(o)) : [];
};

/**
 * What the page keeps on screen that the video has faded out by a step's end
 * (decision 126). A video goes on; a page rests there, to be read. A step
 * the page rests on, or plays to rest on, keeps its caption and its callouts,
 * also while it is paused on the way there. They fade as the page plays on
 * from where it stood still (`left`). Playing on through a step, everything
 * is as in the video.
 */
export const heldAt = (
  overlays: readonly PlannedOverlay[],
  steps: readonly Step[],
  playback: Playback,
  left?: Playback,
): readonly Held[] => {
  const kept = keptAt(overlays, steps, playback);
  const whole = kept.map(({ id }) => ({ id, opacity: 1 }));
  if (!left || !playback.playing) return whole;
  const gone = (playback.t - left.t) / OVERLAY_TIMING.exit;
  if (gone < 0 || gone >= 1) return whole;
  // The next step's caption comes up where this one's is: the two are never on screen together.
  const nextCaption = overlays.some(
    (o) => o.kind === "step" && o.at >= left.t && o.at <= playback.t,
  );
  const fading = keptAt(overlays, steps, left).filter(
    (o) => !kept.includes(o) && !(o.kind === "step" && nextCaption),
  );
  return [...whole, ...fading.map(({ id }) => ({ id, opacity: 1 - gone }))];
};
