import type { TweenSpec } from "../timeline.ts";
import type { Rect } from "./regions.ts";

/** The progress bar's timeline target: how many beats have begun, filling in as each starts. */
export const PROGRESS_TARGET = "progress";

/** How long a segment takes to fill as its beat starts, in seconds. */
const FILL = 0.4;

/**
 * The tweens of the progress bar (decision 065): nothing filled before the
 * first beat, and one more segment as each beat starts, so a viewer sees
 * how far through the video they are.
 */
export const progressTweens = (beats: readonly { readonly start: number }[]): TweenSpec[] =>
  beats.map((beat, i) => ({
    target: PROGRESS_TARGET,
    from: { filled: i },
    to: { filled: i + 1 },
    duration: FILL,
    ease: "outCubic",
    at: beat.start,
  }));

/** How full one segment is, from 0 to 1, when `filled` beats have begun. */
export const segmentFill = (filled: number, index: number): number =>
  Math.min(1, Math.max(0, filled - index));

/**
 * Draws the progress bar in `box`: one segment a beat, across the video.
 * It sits under the scenes' fades and the cards, which cover it while they
 * show. Returns the function that poses it.
 */
export const renderProgress = (
  frame: HTMLElement,
  box: Rect,
  count: number,
): ((state: Readonly<Record<string, Readonly<Record<string, number>>>>) => void) => {
  const bar = document.createElement("div");
  bar.className = "progress";
  Object.assign(bar.style, {
    left: `${box.x}px`,
    top: `${box.y}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
  const fills = Array.from({ length: count }, () => {
    const segment = document.createElement("div");
    segment.className = "progress-segment";
    const fill = document.createElement("div");
    fill.className = "progress-fill";
    segment.append(fill);
    bar.append(segment);
    return fill;
  });
  frame.append(bar);
  return (state) => {
    const filled = state[PROGRESS_TARGET]?.filled ?? 0;
    fills.forEach((fill, i) => {
      fill.style.transform = `scaleX(${segmentFill(filled, i).toFixed(3)})`;
    });
  };
};
